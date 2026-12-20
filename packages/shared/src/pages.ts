import { PAGE_MAP_VERSION, PAGE_SIZE, type PageMap } from "./types";

const stripFragment = (href: string): string => href.split("#")[0];

export function totalPages(map: PageMap): number {
  return Math.max(1, Math.ceil(map.totalChars / map.pageSize));
}

/** 1-based virtual page containing the absolute char offset (clamped). */
export function pageOf(map: PageMap, charOffset: number): number {
  const clamped = Math.min(Math.max(charOffset, 0), Math.max(map.totalChars - 1, 0));
  return Math.min(Math.floor(clamped / map.pageSize) + 1, totalPages(map));
}

/** Absolute char offset where the 1-based virtual page starts (page clamped to the book). */
export function pageStartOffset(map: PageMap, page: number): number {
  const clamped = Math.min(Math.max(page, 1), totalPages(map));
  return (clamped - 1) * map.pageSize;
}

/** Index of the section for href (fragment ignored), or -1. */
export function sectionIndexOf(map: PageMap, href: string): number {
  const target = stripFragment(href);
  return map.sections.findIndex((s) => stripFragment(s.href) === target);
}

export function absoluteOffset(map: PageMap, href: string, localOffset: number): number {
  const i = sectionIndexOf(map, href);
  if (i === -1) throw new Error(`Unknown section href: ${href}`);
  return map.sections[i].firstChar + localOffset;
}

/**
 * Brings a stored page map up to the current page size. Version 1 differs only in `pageSize`:
 * character counting is unchanged, so sections, toc and totalChars stay valid and no re-parse is
 * needed. A future version that changes counting must rebuild the map from the book file instead.
 */
export function upgradePageMap(map: PageMap): PageMap {
  if (map.version >= PAGE_MAP_VERSION) return map;
  return { ...map, version: PAGE_MAP_VERSION, pageSize: PAGE_SIZE };
}
