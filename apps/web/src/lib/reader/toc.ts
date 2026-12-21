import type { PageMap, TocEntry } from "@reader/shared";

/**
 * Index of the TOC entry the reader is in: the one with the greatest charOffset ≤ charOffset
 * (on ties, the later entry). -1 when the position is before every entry.
 * Uses `book.pageMap.toc`, so the index matches the sidebar's chapter list.
 */
export function currentTocIndex(toc: TocEntry[], charOffset: number): number {
  let best = -1;
  for (let i = 0; i < toc.length; i++) {
    const at = toc[i].charOffset;
    if (at <= charOffset && (best === -1 || at >= toc[best].charOffset)) best = i;
  }
  return best;
}

/** The TOC entry the reader is in at `charOffset` of `map`, or undefined before the first entry. */
export function tocEntryAt(map: Pick<PageMap, "toc">, charOffset: number): TocEntry | undefined {
  return map.toc[currentTocIndex(map.toc, charOffset)];
}
