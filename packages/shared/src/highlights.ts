import type { Span } from "./types";

export type SpanChange = {
  create: Span[];
  update: { id: string; span: Span }[];
  remove: string[];
};

type Existing = { id: string; span: Span };

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

/** True if the union of the (start-sorted) spans covers [sel.start, sel.end) with no gap. */
function coversWithoutGap(sortedHits: Existing[], sel: Span): boolean {
  let reach = sel.start;
  for (const { span } of sortedHits) {
    if (span.start > reach) return false;
    reach = Math.max(reach, span.end);
  }
  return reach >= sel.end;
}

/**
 * Pure highlight overlap rules (spec 3.1): decides which highlights to create,
 * update or remove when the user selects `selection`. IDs/timestamps are the caller's job.
 */
export function applySelection(existing: Existing[], selection: Span): SpanChange {
  const change: SpanChange = { create: [], update: [], remove: [] };
  if (selection.start >= selection.end) return change;

  const hits = existing
    .filter((h) => overlaps(h.span, selection))
    .sort((a, b) => a.span.start - b.span.start);

  if (hits.length === 0) {
    change.create.push({ start: selection.start, end: selection.end });
    return change;
  }

  if (coversWithoutGap(hits, selection)) {
    for (const h of hits) {
      const left = h.span.start < selection.start ? { start: h.span.start, end: selection.start } : null;
      const right = h.span.end > selection.end ? { start: selection.end, end: h.span.end } : null;
      if (left) {
        change.update.push({ id: h.id, span: left });
        if (right) change.create.push(right);
      } else if (right) {
        change.update.push({ id: h.id, span: right });
      } else {
        change.remove.push(h.id);
      }
    }
    return change;
  }

  const merged = {
    start: Math.min(selection.start, hits[0].span.start),
    end: Math.max(selection.end, ...hits.map((h) => h.span.end)),
  };
  change.update.push({ id: hits[0].id, span: merged });
  change.remove.push(...hits.slice(1).map((h) => h.id));
  return change;
}
