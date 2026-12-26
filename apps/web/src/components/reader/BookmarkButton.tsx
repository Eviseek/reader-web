"use client";

import { Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isPageBookmarked } from "@/lib/reader/bookmarks";
import { useReaderContext } from "./reader-context";
import { TOOLBAR_ICON_BUTTON, TOOLBAR_ICON_STROKE } from "./chrome-styles";

/**
 * Toggles a bookmark on the current page: outline normally, filled when the page is bookmarked.
 * `className` adds to its classes (the mobile bar makes it a 44 px touch target).
 */
export function BookmarkButton({ className = "" }: { className?: string }) {
  const { bookmarks, relocate, toggleBookmark } = useReaderContext();
  const bookmarked = !!relocate && isPageBookmarked(bookmarks, relocate.charOffset, relocate.endCharOffset);

  return (
    <Button
      variant="ghost"
      size="icon"
      data-testid="bookmark-toggle"
      aria-label="Bookmark this page"
      title={bookmarked ? "Remove bookmark" : "Bookmark this page"}
      aria-pressed={bookmarked}
      disabled={!relocate}
      onClick={() => void toggleBookmark()}
      className={`${TOOLBAR_ICON_BUTTON} ${className}`}
    >
      <Bookmark strokeWidth={TOOLBAR_ICON_STROKE} className={bookmarked ? "fill-current" : undefined} />
    </Button>
  );
}
