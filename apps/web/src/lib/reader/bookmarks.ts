import { PAGE_SIZE, type Bookmark, type PageMap } from "@reader/shared";
import { bucketByToc } from "./search-groups";
import { tocEntryAt } from "./toc";

/** Characters of page text kept in a bookmark label. */
export const LABEL_SNIPPET_MAX = 60;

/**
 * The live bookmarks on the page that starts at `charOffset`: those whose own offset falls in
 * [charOffset, charOffset + PAGE_SIZE). The reader doesn't expose where the visible text ends,
 * so one virtual page stands in for it.
 */
export function bookmarksOnPage(bookmarks: Bookmark[], charOffset: number): Bookmark[] {
  return bookmarks.filter((b) => !b.deletedAt && b.charOffset >= charOffset && b.charOffset < charOffset + PAGE_SIZE);
}

/** Whether the page that starts at `charOffset` is bookmarked. */
export function isPageBookmarked(bookmarks: Bookmark[], charOffset: number): boolean {
  return bookmarksOnPage(bookmarks, charOffset).length > 0;
}

/** First 60 chars of the page text, whitespace collapsed; "…" marks a cut. */
export function pageSnippet(text: string | undefined): string {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return t.length <= LABEL_SNIPPET_MAX ? t : `${t.slice(0, LABEL_SNIPPET_MAX).trimEnd()}…`;
}

/** "{toc label} — {first 60 chars}"; whichever part is missing is left out. */
export function bookmarkLabel(map: PageMap, charOffset: number, pageText: string | undefined): string {
  const chapter = tocEntryAt(map, charOffset)?.label ?? "";
  return [chapter, pageSnippet(pageText)].filter(Boolean).join(" — ");
}

/**
 * Bookmarks grouped by the TOC entry they sit in, in book order. Uses the same bucketing as
 * search. Text before the first TOC entry is labelled "Beginning".
 */
export function groupBookmarksByChapter(map: PageMap, bookmarks: Bookmark[]): { label: string; bookmarks: Bookmark[] }[] {
  const sorted = bookmarks.map((b) => ({ offset: b.charOffset, b })).sort((a, b) => a.offset - b.offset);
  return bucketByToc(map.toc, sorted).map(({ tocIndex, items }) => ({
    label: tocIndex === -1 ? "Beginning" : map.toc[tocIndex].label,
    bookmarks: items.map((i) => i.b),
  }));
}
