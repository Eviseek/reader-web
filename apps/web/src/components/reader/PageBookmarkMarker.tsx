"use client";

import { Bookmark } from "lucide-react";
import { isPageBookmarked } from "@/lib/reader/bookmarks";
import { useReaderContext } from "./reader-context";

/**
 * A ribbon hanging from the top edge of the book area while the current page is bookmarked.
 * Clicking it removes the bookmark. It follows the reader's position (relocate), not the page
 * number in the bottom bar, which can show a held slider target. It is a sibling of the bars so
 * that hiding the bars leaves it visible. Red on --reading is >= 3:1 in both themes (WCAG 1.4.11).
 */
export function PageBookmarkMarker() {
  const { bookmarks, relocate, toggleBookmark } = useReaderContext();
  if (!relocate || !isPageBookmarked(bookmarks, relocate.charOffset)) return null;

  return (
    <button
      type="button"
      data-testid="page-bookmark-marker"
      aria-label="Remove bookmark"
      onClick={() => void toggleBookmark()}
      className="absolute right-6 top-0 z-10 text-red-600 outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-red-400"
    >
      <Bookmark aria-hidden className="size-12 fill-current" />
    </button>
  );
}
