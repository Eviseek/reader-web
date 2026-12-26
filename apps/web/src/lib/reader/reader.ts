import type { BookMeta, FontId, Highlight, Locator, PageMap, Span } from "@reader/shared";

/**
 * The only reader API the UI uses. The implementation (foliate-js) lives in
 * ./foliate/ and is loaded with a dynamic import, so nothing here touches
 * `window` during server rendering.
 */

export type BookInfo = { title: string; author: string; meta: BookMeta };
/** charOffset = absolute offset of the first visible char. */
/**
 * `charOffset` is where the visible text starts, `endCharOffset` where it ends (absolute,
 * exclusive; in 2-page mode it covers both columns). Equal on a screen with no text.
 */
export type RelocateEvent = { locator: Locator; charOffset: number; endCharOffset: number };
/** Already trimmed; a whitespace-only selection is never emitted. */
export type SelectionEvent = { span: Span; text: string; locator: Locator };
/** A span's visible text and a Locator for its start (CFI of the span in its first section). */
export type SpanDescription = { text: string; locator: Locator };
export type SearchOptions = { matchCase: boolean; wholeWords: boolean };
export type SearchMatch = { cfi: string; before: string; match: string; after: string };
export type SearchGroup = { label: string; href: string; matches: SearchMatch[] };
/**
 * A tap on the page (#22): a press released within 500 ms, having moved under 10 px, with no
 * selection up and not on a link or a highlight. `x` is where, as a fraction (0–1) of the book
 * area's width (not the book iframe's, which is many columns wide).
 */
export type TapEvent = { x: number };
export type Appearance = { theme: "light" | "dark"; font: FontId };

export interface Reader {
  /** Attach to a container element. Call before open(). */
  mount(el: HTMLElement): void;
  /**
   * Parse and attach the book. Does not navigate: follow with goTo(savedLocator)
   * or goTo({ charOffset: 0 }) to show a page.
   */
  open(file: Blob, pageMap: PageMap): Promise<BookInfo>;
  close(): void;
  goTo(target: Locator | { charOffset: number } | { href: string } | { cfi: string }): Promise<void>;
  next(): Promise<void>;
  prev(): Promise<void>;
  setLayout(o: { pages: 1 | 2; textSize: number }): void;
  setAppearance(a: Appearance): void;
  /** Replaces all drawn highlights. Drawn from `span`, so they survive layout changes. */
  setHighlights(hs: Highlight[]): void;
  clearSelection(): void;
  /**
   * Text and locator for an absolute span, read from the loaded section documents.
   * Null (never throws) when any part of the span is in a section that isn't loaded.
   */
  describeSpan(span: Span): SpanDescription | null;
  /** Streams one group per section with matches. A new search or clearSearch() stops the old one. */
  search(q: string, o: SearchOptions): AsyncIterable<SearchGroup>;
  clearSearch(): void;
  /** ~1.2 s emphasis on a match in the displayed section (call after goTo({ cfi })). */
  flash(cfi: string): void;
  on(e: "relocate", h: (e: RelocateEvent) => void): () => void;
  on(e: "selection", h: (e: SelectionEvent) => void): () => void;
  on(e: "tap", h: (e: TapEvent) => void): () => void;
}

/** Client only: dynamic-imports the foliate implementation. */
export async function createReader(): Promise<Reader> {
  const { FoliateReader } = await import("./foliate/foliate-reader");
  return new FoliateReader();
}
