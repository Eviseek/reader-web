"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { tocEntryAt } from "@/lib/reader/toc";
import { AmbientChapter } from "./Ambient";
import { BarZone } from "./BarZone";
import { BookmarkButton } from "./BookmarkButton";
import { MOBILE_TOUCH_TARGET, TOOLBAR_ICON_BUTTON, TOOLBAR_ICON_STROKE } from "./chrome-styles";
import { SelectModeButtons } from "./SelectModeButtons";
import { useReaderContext } from "./reader-context";

const MOBILE_SELECT_ORDER = ["highlight", "copy"] as const;

/**
 * The phone top bar (#19): Bookmark, Highlight, Copy, and ✕ on the right, which hides both bars
 * at once. No Library link (owner decision 2), no title, no layout or text-size controls. Hidden,
 * its zone shows the chapter in the top-left corner (#23).
 */
export function MobileTopBar() {
  const { book, relocate, chrome, focusBook } = useReaderContext();
  const entry = relocate ? tocEntryAt(book.pageMap, relocate.charOffset) : undefined;

  return (
    <BarZone
      edge="top"
      visible={chrome.visible}
      // There is no overlay sidebar (or its backdrop) on a phone.
      dimmed={false}
      tintShown={false}
      onActivity={chrome.poke}
      onHold={(on) => chrome.hold("zone-top", on)}
      ambient={<AmbientChapter label={entry?.label} variant="mobile" />}
    >
      <header data-testid="top-bar" className="flex h-12 items-center gap-0.5 bg-reading px-1">
        <BookmarkButton className={MOBILE_TOUCH_TARGET} />
        <SelectModeButtons order={MOBILE_SELECT_ORDER} buttonClassName={MOBILE_TOUCH_TARGET} />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Hide bars"
          title="Hide bars"
          // Focus goes to the book: left on ✕, keyboard focus would sit on a hidden button, and
          // Shift+Tab could press the invisible Copy or Highlight. Leaving the zone also lets
          // its focus hold go, and a later Tab back into the bar brings the bars back.
          onClick={() => {
            chrome.hideNow();
            focusBook();
          }}
          className={`ml-auto ${TOOLBAR_ICON_BUTTON} ${MOBILE_TOUCH_TARGET}`}
        >
          <X strokeWidth={TOOLBAR_ICON_STROKE} />
        </Button>
      </header>
    </BarZone>
  );
}
