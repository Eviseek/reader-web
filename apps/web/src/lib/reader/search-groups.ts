import type { TocEntry } from "@reader/shared";
import { currentTocIndex } from "./toc";

/**
 * Splits items (in book order, each with an absolute character offset) into runs that share
 * a TOC entry. `tocIndex` is -1 for text before the first entry. A section can hold several
 * chapters, so search groups follow the TOC, not the files.
 */
export function bucketByToc<T extends { offset: number }>(toc: TocEntry[], items: T[]): { tocIndex: number; items: T[] }[] {
  const out: { tocIndex: number; items: T[] }[] = [];
  for (const item of items) {
    const tocIndex = currentTocIndex(toc, item.offset);
    const last = out.at(-1);
    if (last && last.tocIndex === tocIndex) last.items.push(item);
    else out.push({ tocIndex, items: [item] });
  }
  return out;
}

/** Whether TOC entry `tocIndex` goes on into the next section (which starts at `nextSectionStart`). */
export function continuesInto(toc: TocEntry[], nextSectionStart: number | undefined, tocIndex: number): boolean {
  return nextSectionStart !== undefined && currentTocIndex(toc, nextSectionStart) === tocIndex;
}
