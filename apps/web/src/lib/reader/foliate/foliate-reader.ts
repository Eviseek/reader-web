import { sectionIndexOf, type Highlight, type Locator, type PageMap, type Span } from "@reader/shared";
// Side effect: registers the <foliate-view> custom element (and, lazily, <foliate-paginator>).
import "../../../../vendor/foliate-js/view.js";
import { Overlayer as OverlayerJs } from "../../../../vendor/foliate-js/overlayer.js";
import type {
  Appearance,
  BookInfo,
  Reader,
  RelocateEvent,
  SearchGroup,
  SearchMatch,
  SearchOptions,
  SelectionEvent,
  SpanDescription,
  TapEvent,
} from "../reader";
import { bucketByToc, continuesInto } from "../search-groups";
import { normalizedText, offsetOfPoint, rangeFromOffsets, trimSpan } from "../text-offsets";
import type { DrawAnnotationDetail, DrawFn, FoliateBook, FoliateView, RelocateDetail } from "./foliate-types";
import { installTestHook } from "./install-test-hook";
import { openEpub } from "./load-book";
import { bookMetadata } from "./metadata";
import { sectionDocument } from "./page-map";
import { HIGHLIGHT, PAGE_MARGIN_BLOCK, SEARCH_COLOR, bookCss } from "./styles";

const Overlayer = OverlayerJs as unknown as { highlight: DrawFn; outline: DrawFn };

const FLASH_KEY = "reader-flash";
const FLASH_MS = 1200;
const CONTEXT_CHARS = 40;
/** A tap (#22) lifts within this long of the press… */
const TAP_MAX_MS = 500;
/** …and moves less than this (a swipe moves more, and foliate turns the page for it). */
const TAP_SLOP_PX = 10;
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const isSpace = (c: string | undefined) => c !== undefined && /\s/.test(c);

/** What a drawn highlight covers, for the e2e test hook (Review Focus 2). */
type DrawnOverlay = { range: Range; element: SVGElement };
/** Install window.__readerTest (see ../test-hook.ts) outside production builds. */
const TEST_HOOK = process.env.NODE_ENV !== "production";

type Handlers = {
  relocate: Set<(e: RelocateEvent) => void>;
  selection: Set<(e: SelectionEvent) => void>;
  tap: Set<(e: TapEvent) => void>;
};

export class FoliateReader implements Reader {
  private container: HTMLElement | null = null;
  private view: FoliateView | null = null;
  private book: FoliateBook | null = null;
  private pageMap: PageMap | null = null;
  private layout: { pages: 1 | 2; textSize: number } = { pages: 2, textSize: 100 };
  private appearance: Appearance = { theme: "light", font: "publisher" };
  private highlights: Highlight[] = [];
  /** cfi → highlight, for annotations drawn in the currently loaded section. */
  private drawn = new Map<string, Highlight>();
  /** cfi → the range and SVG drawn for it; only kept for the test hook. */
  private drawnOverlay = new Map<string, DrawnOverlay>();
  private removeTestHook: (() => void) | null = null;
  private lastRelocate: RelocateEvent | null = null;
  /** The selection last emitted, until it is cleared, so it isn't handled twice. */
  private lastEmitted: { doc: Document; start: number; end: number } | null = null;
  private searchGeneration = 0;
  /** Number of search() calls, exposed to the e2e hook. */
  private searchCalls = 0;
  private flashTimer: ReturnType<typeof setTimeout> | undefined;
  private handlers: Handlers = { relocate: new Set(), selection: new Set(), tap: new Set() };

  mount(el: HTMLElement): void {
    this.container = el;
    if (this.view && this.view.parentElement !== el) el.append(this.view);
  }

  async open(file: Blob, pageMap: PageMap): Promise<BookInfo> {
    this.close();
    const book = await openEpub(file);
    const view = document.createElement("foliate-view") as FoliateView;
    view.style.display = "block";
    view.style.width = "100%";
    view.style.height = "100%";
    this.book = book;
    this.pageMap = pageMap;
    this.view = view;

    view.addEventListener("load", (e) => {
      const { doc, index } = (e as CustomEvent<{ doc: Document; index: number }>).detail;
      this.onSectionLoad(doc, index);
    });
    view.addEventListener("relocate", (e) => this.onRelocate((e as CustomEvent<RelocateDetail>).detail));
    view.addEventListener("create-overlay", () => {
      // The overlayer is attached right after this event returns; draw on the next microtask.
      this.drawn.clear();
      this.drawnOverlay.clear();
      queueMicrotask(() => this.drawHighlights());
    });
    view.addEventListener("draw-annotation", (e) => {
      const { draw, annotation, range } = (e as CustomEvent<DrawAnnotationDetail>).detail;
      if (!this.drawn.has(annotation.value)) return;
      const highlight: DrawFn = (rects, options) => {
        const element = Overlayer.highlight(rects, options);
        // The overlayer calls this again on every redraw (layout change), so it stays current.
        if (TEST_HOOK) this.drawnOverlay.set(annotation.value, { range, element });
        return element;
      };
      draw(highlight, { color: HIGHLIGHT[this.appearance.theme].color });
    });

    this.container?.append(view);
    // Inline, not a method: a dead `if` is removed from the production bundle, a method would stay.
    if (TEST_HOOK) {
      this.removeTestHook = installTestHook({
        goTo: (target) => this.goTo(target),
        searchCalls: () => this.searchCalls,
        relocate: () => this.lastRelocate && { charOffset: this.lastRelocate.charOffset, endCharOffset: this.lastRelocate.endCharOffset },
        viewRect: () => this.view?.getBoundingClientRect(),
        drawn: () => this.drawnOverlay.values(),
      });
    }
    await view.open(book);
    view.renderer.setAttribute("flow", "paginated");
    this.applyLayout();
    this.applyAppearance();
    // The paginator's ResizeObserver delivers its first notification at the next rendering
    // step. If that lands while the first section's iframe is still loading, foliate tries to
    // lay out a document without a <body> and throws. Let it fire before callers goTo().
    await nextFrame();
    await nextFrame();

    const name = file instanceof File ? file.name : "";
    const { title, author, meta } = bookMetadata(book, name);
    return {
      title,
      author,
      meta,
    };
  }

  close(): void {
    this.searchGeneration++;
    clearTimeout(this.flashTimer);
    if (this.view) {
      this.view.close();
      this.view.remove();
    }
    this.book?.destroy?.();
    this.view = null;
    this.book = null;
    this.pageMap = null;
    this.turning = Promise.resolve(); // a reused reader must not wait on the previous book's turn
    this.highlights = []; // a reused reader must not draw the previous book's spans
    this.drawn.clear();
    this.drawnOverlay.clear();
    this.removeTestHook?.();
    this.removeTestHook = null;
  }

  async goTo(target: Locator | { charOffset: number } | { href: string } | { cfi: string }): Promise<void> {
    // foliate's goTo() silently returns while a page turn is in flight (its paginator is locked
    // from the start of next()/prev(), through a section load, until 100 ms after). A jump
    // (sidebar entry, bookmark) made just after an arrow key would be dropped. Wait it out.
    await this.turning;
    const view = this.view;
    if (!view) return;
    if ("charOffset" in target) return this.goToOffset(target.charOffset);
    if ("href" in target) {
      const loc = target as Locator;
      if (loc.cfi) {
        try {
          if (await view.goTo(loc.cfi)) return;
        } catch {
          // Unresolvable CFI: fall back to progression / href below.
        }
      }
      const map = this.pageMap;
      const i = map ? sectionIndexOf(map, loc.href) : -1;
      if (map && i >= 0 && typeof loc.progression === "number") {
        const s = map.sections[i];
        return this.goToOffset(s.firstChar + Math.round(loc.progression * s.charCount), i);
      }
      await view.goTo(loc.href);
      return;
    }
    await view.goTo(target.cfi);
  }

  next(): Promise<void> {
    return this.turn(this.view?.next());
  }

  prev(): Promise<void> {
    return this.turn(this.view?.prev());
  }

  /** The page turn in flight (never rejects), so goTo() can wait for foliate to unlock. */
  private turning: Promise<void> = Promise.resolve();

  private turn(p: Promise<void> | undefined): Promise<void> {
    const turn = p ?? Promise.resolve();
    // A turn that foliate drops (it is locked) resolves at once: it must not replace the turn
    // that is really in flight, so keep waiting for both.
    this.turning = Promise.all([this.turning, turn.catch(() => {})]).then(() => {});
    return turn;
  }

  setLayout(o: { pages: 1 | 2; textSize: number }): void {
    this.layout = { ...o };
    this.applyLayout();
    this.applyStyles();
  }

  setAppearance(a: Appearance): void {
    this.appearance = { ...a };
    this.applyAppearance();
  }

  setHighlights(hs: Highlight[]): void {
    this.highlights = hs.filter((h) => !h.deletedAt);
    this.drawHighlights();
  }

  describeSpan(span: Span): SpanDescription | null {
    // Callers fall back to text they already have, so any failure here is just "unknown".
    try {
      return this.describeLoadedSpan(span);
    } catch (e) {
      console.warn("describeSpan failed", e);
      return null;
    }
  }

  private describeLoadedSpan(span: Span): SpanDescription | null {
    const view = this.view;
    const map = this.pageMap;
    if (!view || !map || span.start >= span.end) return null;
    const loaded = new Map(view.renderer.getContents().map((c) => [c.index, c.doc]));
    const parts: string[] = [];
    let first: { doc: Document; index: number; start: number; end: number } | null = null;
    for (let index = 0; index < map.sections.length; index++) {
      const s = map.sections[index];
      const start = Math.max(span.start, s.firstChar) - s.firstChar;
      const end = Math.min(span.end, s.firstChar + s.charCount) - s.firstChar;
      if (end <= start) continue;
      const doc = loaded.get(index);
      if (!doc) return null; // part of the span is in a section that isn't loaded
      parts.push(normalizedText(doc).slice(start, end));
      first ??= { doc, index, start, end };
    }
    if (!first) return null;
    // Sections are separate blocks, so their texts are joined with a space.
    return { text: parts.join(" "), locator: this.locatorFor(first.doc, first.index, first.start, first.end) };
  }

  clearSelection(): void {
    this.lastEmitted = null;
    this.view?.deselect();
  }

  search(q: string, o: SearchOptions): AsyncIterable<SearchGroup> {
    // Bump the generation now (not on first next()) so an older search stops at once.
    this.searchCalls++;
    return this.searchGroups(++this.searchGeneration, q, o);
  }

  private async *searchGroups(generation: number, q: string, o: SearchOptions): AsyncGenerator<SearchGroup> {
    const view = this.view;
    const book = this.book;
    if (!view || !book || !q.trim()) return;
    const results = view.search({
      query: q,
      matchCase: o.matchCase,
      matchWholeWords: o.wholeWords,
      draw: Overlayer.outline,
      drawOptions: { color: SEARCH_COLOR[this.appearance.theme], width: 2 },
    });
    // A section can hold several chapters (and a chapter can span sections), so results are
    // regrouped by TOC entry. The last bucket of a section is held back only when its chapter
    // continues into the next section; otherwise it is emitted at once.
    const map = this.pageMap;
    let pending: { tocIndex: number; group: SearchGroup } | null = null;
    const toGroup = (tocIndex: number, label: string, href: string, matches: SearchMatch[]): SearchGroup => {
      const entry = map?.toc[tocIndex];
      return { label: entry?.label ?? label, href: entry?.href ?? href, matches };
    };
    // Returning from the loop (a newer search, clearSearch, or the consumer breaking) calls results.return().
    for await (const r of results) {
      if (generation !== this.searchGeneration) return;
      if (typeof r !== "object" || !("subitems" in r) || !r.subitems.length) continue;
      const index = view.resolveCFI(r.subitems[0].cfi).index;
      const section = map?.sections[index];
      const sectionBook = book.sections[index];
      if (!map || !section || !sectionBook) {
        yield {
          label: r.label || `Section ${index + 1}`,
          href: sectionBook?.id ?? "",
          matches: r.subitems.map(({ cfi, excerpt }) => ({ cfi, before: excerpt.pre, match: excerpt.match, after: excerpt.post })),
        };
        continue;
      }
      const doc = await sectionDocument(book, sectionBook);
      if (generation !== this.searchGeneration) return;
      const located = r.subitems.map(({ cfi, excerpt }) => {
        const anchor = view.resolveCFI(cfi).anchor(doc);
        const local = anchor && typeof anchor === "object" && "startContainer" in anchor
          ? Math.min(offsetOfPoint(doc, anchor.startContainer, anchor.startOffset), section.charCount)
          : 0;
        const match: SearchMatch = { cfi, before: excerpt.pre, match: excerpt.match, after: excerpt.post };
        return { offset: section.firstChar + local, match };
      });
      const fallbackLabel = r.label || `Section ${index + 1}`;
      const buckets = bucketByToc(map.toc, located);
      for (const [i, bucket] of buckets.entries()) {
        const matches = bucket.items.map((x) => x.match);
        let group: SearchGroup;
        if (i === 0 && pending && pending.tocIndex === bucket.tocIndex) {
          group = { ...pending.group, matches: [...pending.group.matches, ...matches] };
          pending = null;
        } else {
          if (pending) {
            yield pending.group;
            pending = null;
            if (generation !== this.searchGeneration) return;
          }
          group = toGroup(bucket.tocIndex, fallbackLabel, sectionBook.id, matches);
        }
        const last = i === buckets.length - 1;
        if (last && continuesInto(map.toc, map.sections[index + 1]?.firstChar, bucket.tocIndex)) {
          pending = { tocIndex: bucket.tocIndex, group };
        } else {
          yield group;
          if (generation !== this.searchGeneration) return;
        }
      }
    }
    if (pending && generation === this.searchGeneration) yield pending.group;
  }

  clearSearch(): void {
    this.searchGeneration++;
    this.view?.clearSearch();
  }

  flash(cfi: string): void {
    const view = this.view;
    if (!view) return;
    const contents = view.renderer.getContents()[0];
    if (!contents?.overlayer) return;
    let range: Range | null = null;
    try {
      const resolved = view.resolveCFI(cfi);
      if (resolved.index !== contents.index) return;
      const anchor = resolved.anchor(contents.doc);
      // Not `instanceof Range`: the range belongs to the iframe's realm, not ours.
      range = anchor && typeof anchor === "object" && "collapsed" in anchor ? anchor : null;
    } catch {
      return;
    }
    if (!range) return;
    const { overlayer } = contents;
    const color = SEARCH_COLOR[this.appearance.theme];
    clearTimeout(this.flashTimer);
    overlayer.add(FLASH_KEY, range, (rects) => {
      const g = Overlayer.highlight(rects, { color });
      g.style.opacity = "0.35";
      g.style.mixBlendMode = "normal";
      return g;
    });
    this.flashTimer = setTimeout(() => overlayer.remove(FLASH_KEY), FLASH_MS);
  }

  on(e: "relocate", h: (e: RelocateEvent) => void): () => void;
  on(e: "selection", h: (e: SelectionEvent) => void): () => void;
  on(e: "tap", h: (e: TapEvent) => void): () => void;
  on(
    e: "relocate" | "selection" | "tap",
    h: ((e: RelocateEvent) => void) | ((e: SelectionEvent) => void) | ((e: TapEvent) => void),
  ): () => void {
    const set = this.handlers[e] as Set<typeof h>;
    set.add(h);
    return () => set.delete(h);
  }

  // ---- internals ----

  private applyLayout(): void {
    const renderer = this.view?.renderer;
    renderer?.setAttribute("max-column-count", String(this.layout.pages));
    renderer?.setAttribute("margin", PAGE_MARGIN_BLOCK);
  }

  private applyStyles(): void {
    this.view?.renderer?.setStyles(bookCss(this.appearance, this.layout, location.origin));
  }

  private applyAppearance(): void {
    const view = this.view;
    if (!view) return;
    const h = HIGHLIGHT[this.appearance.theme];
    view.style.setProperty("--overlayer-highlight-opacity", h.opacity);
    view.style.setProperty("--overlayer-highlight-blend-mode", h.blendMode);
    this.applyStyles();
    this.drawHighlights(); // the color is chosen per theme at draw time
  }

  /** The loaded section, with the overlayer if it is attached yet. */
  private current() {
    const contents = this.view?.renderer?.getContents()[0];
    const section = contents && this.pageMap?.sections[contents.index];
    return contents && section ? { ...contents, section } : null;
  }

  /** Re-draws `this.highlights` that fall in the loaded section, computing CFIs from spans. */
  private drawHighlights(): void {
    const view = this.view;
    const cur = this.current();
    if (!view || !cur?.overlayer) return;
    for (const cfi of this.drawn.keys()) void view.deleteAnnotation({ value: cfi });
    this.drawn.clear();
    this.drawnOverlay.clear();
    const { firstChar, charCount } = cur.section;
    for (const h of this.highlights) {
      const start = h.span.start - firstChar;
      const end = h.span.end - firstChar;
      if (end <= 0 || start >= charCount) continue;
      const range = rangeFromOffsets(cur.doc, start, end);
      if (range.collapsed) continue;
      const cfi = view.getCFI(cur.index, range);
      this.drawn.set(cfi, h);
      void view.addAnnotation({ value: cfi });
    }
  }

  private onRelocate(detail: RelocateDetail): void {
    const view = this.view;
    const map = this.pageMap;
    const cur = this.current();
    if (!view || !map || !cur) return;
    const index = detail.section?.current ?? cur.index;
    const section = map.sections[index];
    if (!section) return;
    const range = detail.range;
    const doc = range?.startContainer.ownerDocument ?? cur.doc;
    const local = range ? Math.min(offsetOfPoint(doc, range.startContainer, range.startOffset), section.charCount) : 0;
    const charOffset = section.firstChar + local;
    const cfi = range ? view.getCFI(index, firstCharRange(doc, local)) : detail.cfi;
    const locator: Locator = {
      href: section.href,
      progression: section.charCount ? local / section.charCount : 0,
      totalProgression: map.totalChars ? charOffset / map.totalChars : 0,
      cfi,
      text: { after: normalizedText(doc).slice(local, local + 120) },
    };
    const localEnd = range
      ? Math.min(offsetOfPoint(doc, range.endContainer, range.endOffset), section.charCount)
      : Math.min(local + map.pageSize, section.charCount);
    const endCharOffset = Math.max(charOffset, section.firstChar + localEnd);
    const event: RelocateEvent = { locator, charOffset, endCharOffset };
    this.lastRelocate = event;
    for (const h of this.handlers.relocate) h(event);
  }

  private onSectionLoad(doc: Document, index: number): void {
    const emit = () => setTimeout(() => this.emitSelection(doc, index), 0);
    doc.addEventListener("pointerup", emit);
    this.detectTaps(doc);
    doc.addEventListener("keyup", (e) => {
      if (e.shiftKey || e.key === "Shift") emit();
    });
    // Key presses inside the book's iframe don't reach the app's window. Re-dispatch them
    // from <foliate-view> so the UI's page-turn keys work after clicking into the text.
    doc.addEventListener("keydown", (e) => {
      const t = e.target as { tagName?: string; isContentEditable?: boolean } | null;
      if (t?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t?.tagName?.toUpperCase() ?? "")) return;
      const forwarded = new KeyboardEvent("keydown", {
        key: e.key,
        code: e.code,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        bubbles: true,
        cancelable: true,
      });
      this.view?.dispatchEvent(forwarded);
      if (forwarded.defaultPrevented) e.preventDefault();
    });
  }

  /**
   * Emits `tap` (#22) for a short, still press on the page. Detected here because the book
   * iframe's pointer events never reach the app's page. Not a tap: a press held 500 ms or more
   * (a long press selects text), one that moves 10 px or more (a swipe, which foliate's paginator
   * turns the page for), one that starts or ends with a selection up (it only dismisses it, or
   * made it), and one on a link (foliate follows it) or on a highlight.
   */
  private detectTaps(doc: Document): void {
    let down: { id: number; x: number; y: number; t: number } | null = null;
    const hasSelection = () => {
      const sel = doc.getSelection();
      return !!sel && sel.rangeCount > 0 && !sel.isCollapsed;
    };
    doc.addEventListener("pointerdown", (e) => {
      // screenX/Y, not clientX/Y: a swipe scrolls the iframe under the finger, which moves the
      // client point even when the finger holds still.
      down = e.isPrimary && e.button === 0 && !hasSelection() ? { id: e.pointerId, x: e.screenX, y: e.screenY, t: e.timeStamp } : null;
    });
    doc.addEventListener("pointercancel", () => {
      down = null;
    });
    doc.addEventListener("pointerup", (e) => {
      const d = down;
      down = null;
      if (!d || e.pointerId !== d.id) return;
      if (e.timeStamp - d.t >= TAP_MAX_MS || Math.hypot(e.screenX - d.x, e.screenY - d.y) >= TAP_SLOP_PX) return;
      // Not `instanceof Element`: the target belongs to the iframe's realm.
      const target = e.target as { closest?(selector: string): unknown } | null;
      if (target?.closest?.("a[href]")) return;
      if (this.highlightAt(doc, e.clientX, e.clientY)) return;
      const x = this.tapX(doc, e.clientX);
      if (x === null) return;
      // After the selection handler's turn (also a timeout), so a selection made by this very
      // press (e.g. a double tap on a word) is seen.
      setTimeout(() => {
        if (hasSelection()) return;
        const event: TapEvent = { x };
        for (const h of this.handlers.tap) h(event);
      }, 0);
    });
  }

  /** Whether a drawn highlight (not a search mark or a flash) is under a point of `doc`. */
  private highlightAt(doc: Document, x: number, y: number): boolean {
    const overlayer = this.view?.renderer.getContents().find((c) => c.doc === doc)?.overlayer;
    const [key] = overlayer?.hitTest({ x, y }) ?? [];
    return key !== undefined && this.drawn.has(key);
  }

  /**
   * A point's x in `doc` as a fraction of the book area's width. In paginated mode the iframe is
   * many columns wide and scrolled, so go through its rect in the page.
   */
  private tapX(doc: Document, clientX: number): number | null {
    const frame = doc.defaultView?.frameElement;
    const view = this.view;
    if (!frame || !view) return null;
    const area = view.getBoundingClientRect();
    if (area.width <= 0) return null;
    const x = (frame.getBoundingClientRect().left + clientX - area.left) / area.width;
    return Math.min(1, Math.max(0, x));
  }

  private emitSelection(doc: Document, index: number): void {
    const view = this.view;
    const section = this.pageMap?.sections[index];
    const sel = doc.getSelection();
    if (!view || !section || !sel || sel.rangeCount === 0 || sel.isCollapsed) {
      this.lastEmitted = null;
      return;
    }
    const range = sel.getRangeAt(0);
    // Clamp to the section's page-map range so a span never spills into the next section, and
    // trim edge whitespace. A whitespace-only selection gives null (Review Focus 4).
    const local = trimSpan(
      normalizedText(doc),
      offsetOfPoint(doc, range.startContainer, range.startOffset),
      offsetOfPoint(doc, range.endContainer, range.endOffset),
      section.charCount,
    );
    if (!local) return;
    // Another pointerup or Shift keyup while the same selection is still up (it is cleared only
    // after the action finishes) must not apply it again: in Highlight mode that would undo it.
    const last = this.lastEmitted;
    if (last && last.doc === doc && last.start === local.start && last.end === local.end) return;
    this.lastEmitted = { doc, ...local };
    const locator = this.locatorFor(doc, index, local.start, local.end);
    const event: SelectionEvent = {
      span: { start: section.firstChar + local.start, end: section.firstChar + local.end },
      text: locator.text?.highlight ?? "",
      locator,
    };
    for (const h of this.handlers.selection) h(event);
  }

  /** Locator for the local span [start, end) of a loaded section: its CFI range plus context text. */
  private locatorFor(doc: Document, index: number, start: number, end: number): Locator {
    const view = this.view!;
    const map = this.pageMap!;
    const section = map.sections[index];
    const text = normalizedText(doc);
    const absStart = section.firstChar + start;
    return {
      href: section.href,
      progression: section.charCount ? start / section.charCount : 0,
      totalProgression: map.totalChars ? absStart / map.totalChars : 0,
      cfi: view.getCFI(index, rangeFromOffsets(doc, start, end)),
      text: {
        before: text.slice(Math.max(0, start - CONTEXT_CHARS), start),
        highlight: text.slice(start, end),
        after: text.slice(end, end + CONTEXT_CHARS),
      },
    };
  }

  private async goToOffset(charOffset: number, knownIndex?: number): Promise<void> {
    const view = this.view;
    const map = this.pageMap;
    const book = this.book;
    if (!view || !map || !book) return;
    if (charOffset <= 0 && knownIndex === undefined) {
      const first = Math.max(0, book.sections.findIndex((s) => s.linear !== "no"));
      await view.renderer.goTo({ index: first, anchor: 0 });
      return;
    }
    const index = knownIndex ?? sectionOfOffset(map, charOffset);
    if (index < 0) return;
    const s = map.sections[index];
    const local = Math.min(Math.max(charOffset - s.firstChar, 0), s.charCount);
    await view.renderer.goTo({ index, anchor: (doc: Document) => firstCharRange(doc, local) });
  }
}

/**
 * A one-character range on the first visible (non-space) char at or after `local`.
 * Navigation anchors must not be collapsed or start on whitespace: foliate scrolls to the
 * anchor's first client rect, and a collapsed point (or a space) at a column break reports
 * a rect at the end of the *previous* column, so resuming would land one screen early.
 */
function firstCharRange(doc: Document, local: number): Range {
  const text = normalizedText(doc);
  let start = local;
  while (start < text.length && isSpace(text[start])) start++;
  return start < text.length ? rangeFromOffsets(doc, start, start + 1) : rangeFromOffsets(doc, local, local);
}

/** Section containing an absolute offset; past the end → the last non-empty section. */
function sectionOfOffset(map: PageMap, charOffset: number): number {
  const i = map.sections.findIndex((s) => charOffset >= s.firstChar && charOffset < s.firstChar + s.charCount);
  if (i >= 0) return i;
  for (let k = map.sections.length - 1; k >= 0; k--) if (map.sections[k].charCount > 0) return k;
  return map.sections.length - 1;
}
