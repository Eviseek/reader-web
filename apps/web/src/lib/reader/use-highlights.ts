"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { applySelection as applySpanSelection, type Highlight, type Locator, type Span } from "@reader/shared";
import { useLibraryStore } from "@/lib/store/store-context";
import type { Reader, SelectionEvent, SpanDescription } from "./reader";
import { trimSpan } from "./text-offsets";

type Piece = { span: Span; text: string; locator: Locator };

/**
 * Text for `span` rebuilt from pieces whose text we already know (the selection and the
 * existing highlights), or null if they don't cover every char. A piece's text is the
 * normalized text of its span, so text[i] is the char at span.start + i.
 */
function stitchText(pieces: Piece[], span: Span): string | null {
  const chars: (string | undefined)[] = new Array(span.end - span.start);
  for (const p of pieces) {
    if (p.text.length !== p.span.end - p.span.start) continue; // not a plain slice: can't index into it
    for (let i = Math.max(p.span.start, span.start); i < Math.min(p.span.end, span.end); i++) {
      chars[i - span.start] = p.text[i - p.span.start];
    }
  }
  for (let i = 0; i < chars.length; i++) if (chars[i] === undefined) return null;
  return chars.join("");
}

/** Locator of the piece that starts at `pos` (or else contains it). */
function locatorAt(pieces: Piece[], pos: number): Locator | undefined {
  return (
    pieces.find((p) => p.span.start === pos)?.locator ??
    pieces.find((p) => p.span.start <= pos && pos < p.span.end)?.locator
  );
}

export type HighlightPlan = {
  upserts: Highlight[];
  removeIds: string[];
  /** The live highlights after the change, sorted by span.start. */
  next: Highlight[];
};

/**
 * Turns a selection into Highlight records (spec 3.1 overlap rules via applySelection):
 * new records get an id and timestamps, updated ones a new updatedAt, removed ones are
 * listed for soft deletion. Text and locator are recomputed from the span with `describe`;
 * when it can't (a section isn't loaded) they are rebuilt from what we already know, so a
 * merge or split never loses text. Edge whitespace left on a split remainder is trimmed.
 */
export function planHighlightChanges(
  existing: Highlight[],
  selection: SelectionEvent,
  bookId: string,
  describe: (span: Span) => SpanDescription | null,
  now: string,
  newId: () => string = () => crypto.randomUUID(),
): HighlightPlan {
  const change = applySpanSelection(existing, selection.span);
  const pieces: Piece[] = [selection, ...existing];
  const textAndLocator = (span: Span, fallback: Piece): { text: string; locator: Locator } =>
    describe(span) ?? {
      text: stitchText(pieces, span) ?? fallback.text,
      locator: locatorAt(pieces, span.start) ?? fallback.locator,
    };
  /**
   * The record fields for a changed span. A split leaves the space next to the removed part
   * on the remainder ("truth " / " acknowledged"), so edge whitespace is trimmed off; null
   * when nothing but whitespace is left.
   */
  const resolve = (span: Span, fallback: Piece): Piece | null => {
    const d = textAndLocator(span, fallback);
    const len = span.end - span.start;
    if (d.text.length !== len) return { span, ...d }; // fallback text that isn't a plain slice: keep as is
    const t = trimSpan(d.text, 0, len, len);
    if (!t) return null;
    if (t.start === 0 && t.end === len) return { span, ...d };
    const trimmed = { start: span.start + t.start, end: span.start + t.end };
    return { span: trimmed, ...(describe(trimmed) ?? { text: d.text.slice(t.start, t.end), locator: d.locator }) };
  };

  const byId = new Map(existing.map((h) => [h.id, h]));
  const upserts: Highlight[] = [];
  const removeIds = [...change.remove];
  for (const { id, span } of change.update) {
    const old = byId.get(id);
    if (!old) continue;
    const r = resolve(span, old);
    if (r) upserts.push({ ...old, ...r, updatedAt: now });
    else removeIds.push(id);
  }
  for (const span of change.create) {
    const r = resolve(span, selection);
    if (r) upserts.push({ id: newId(), bookId, ...r, createdAt: now, updatedAt: now });
  }

  const gone = new Set([...removeIds, ...upserts.map((h) => h.id)]);
  const next = [...existing.filter((h) => !gone.has(h.id)), ...upserts].sort((a, b) => a.span.start - b.span.start);
  return { upserts, removeIds, next };
}

/**
 * The book's highlights: loads them, keeps the reader's drawing in sync, and applies
 * selections (Instant Highlight). Selections are applied one at a time, in order, so a quick
 * second selection sees the first one's result.
 */
export function useHighlights(
  bookId: string,
  reader: Reader | null,
): { highlights: Highlight[]; applySelection(e: SelectionEvent): Promise<void> } {
  const store = useLibraryStore();
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const current = useRef<Highlight[]>([]);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const loadFailed = useRef(false);
  const readerRef = useRef(reader);

  useEffect(() => {
    readerRef.current = reader;
  }, [reader]);

  useEffect(() => {
    let cancelled = false;
    loadFailed.current = false;
    current.current = [];
    queue.current = store.listHighlights(bookId).then(
      (hs) => {
        if (cancelled) return;
        current.current = hs;
        setHighlights(hs);
      },
      (e: unknown) => {
        if (cancelled) return;
        console.error("Failed to load highlights", e);
        // Without the saved highlights, the overlap rules would run on the wrong data.
        loadFailed.current = true;
        toast.error("Couldn't load highlights.");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [store, bookId]);

  useEffect(() => {
    reader?.setHighlights(highlights);
  }, [reader, highlights]);

  const applySelection = useCallback(
    (e: SelectionEvent) => {
      const run = queue.current.then(async () => {
        if (loadFailed.current) {
          toast.error("Couldn't save the highlight.");
          return;
        }
        // Everything is inside the try: planning can throw too (e.g. crypto.randomUUID is
        // missing outside secure contexts), and the user must hear about it either way.
        try {
          const plan = planHighlightChanges(
            current.current,
            e,
            bookId,
            (span) => readerRef.current?.describeSpan(span) ?? null,
            new Date().toISOString(),
          );
          if (plan.upserts.length === 0 && plan.removeIds.length === 0) return;
          await store.applyHighlightChanges(bookId, plan.upserts, plan.removeIds);
          current.current = plan.next;
          setHighlights(plan.next);
        } catch (err) {
          console.error("Failed to save highlight", err);
          toast.error("Couldn't save the highlight.");
        }
      });
      // The queue's tail must never reject, or every later selection would be skipped silently.
      queue.current = run.catch(() => {});
      return run;
    },
    [store, bookId],
  );

  return { highlights, applySelection };
}
