"use client";

import { Bookmark } from "lucide-react";
import { isPageBookmarked } from "@/lib/reader/bookmarks";
import { useReaderContext } from "./reader-context";

/**
 * A ribbon hanging from the top edge of the book area while the current page is bookmarked.
 * Clicking it removes the bookmark. It follows the reader's position (relocate), not the page
 * number in the bottom bar, which can show a held slider target. It is a sibling of the bars so
 * that hiding the bars leaves it visible. It is sized by the width of the book area
 * (the <main> is a container), not the viewport: a pinned sidebar takes 280 px of it. From 65rem
 * (1040 px) up it is 48 px at right-6; narrower it shrinks to 24 px at right-0 so it fits the right
 * page margin (~27 px at 390 px) and covers no text; the top bar's bookmark button still toggles it
 * there. 65rem is the smallest area where the 48 px marker covered 0 characters on all 5 pages
 * sampled, and it stays 0 at every wider area up to 1920 px (1040 px: 0; 1020 px: 2-3 chars). Red on --reading is >= 3:1 in both themes (WCAG 1.4.11).
 */
export function PageBookmarkMarker() {
  const { bookmarks, relocate, toggleBookmark } = useReaderContext();
  if (!relocate || !isPageBookmarked(bookmarks, relocate.charOffset, relocate.endCharOffset)) return null;

  return (
    <button
      type="button"
      data-testid="page-bookmark-marker"
      aria-label="Remove bookmark"
      onClick={() => void toggleBookmark()}
      className="absolute right-0 top-0 @min-[65rem]:right-6 z-10 text-red-600 outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-red-400"
    >
      <Bookmark aria-hidden className="size-6 fill-current @min-[65rem]:size-12" />
    </button>
  );
}
