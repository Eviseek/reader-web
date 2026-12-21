"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { tocEntryAt } from "@/lib/reader/toc";
import { AmbientPage } from "./Ambient";
import { BarZone } from "./BarZone";
import { useReaderContext } from "./reader-context";
import { useSliderJump } from "./use-slider-jump";

/**
 * ‹ | 8/500 · Chapter I. | page slider | › (owner decision 3). While auto-hidden (#8), its zone
 * shows only the page count, in the lower-right corner. Pages are virtual, so they never
 * change with the layout. While the slider is dragged, the count and chapter preview the page
 * under the thumb; releasing it (or a keyboard step) jumps to that page's first char, and the
 * target is held until the reader moves (`useSliderJump`, shared with the phone's progress panel).
 */
export function BottomBar() {
  const { book, reader, relocate, next, prev, focusBook, sidebar, chrome } = useReaderContext();
  const { shown, total, at, onValueChange, onValueCommitted } = useSliderJump();
  const entry = tocEntryAt(book.pageMap, at);

  // As with the slider: a pointer click hands focus to the book, so Space then turns forward
  // instead of pressing ‹ again; a keyboard press (Enter/Space, `detail` 0) keeps focus here.
  const turn = (go: () => void, clicks: number) => {
    go();
    if (clicks > 0) focusBook();
  };

  return (
    <BarZone
      edge="bottom"
      visible={chrome.visible}
      dimmed={sidebar.overlay && (sidebar.open || sidebar.leaving)}
      tintShown={sidebar.open && chrome.visible}
      onActivity={chrome.poke}
      onHold={(on) => chrome.hold("zone-bottom", on)}
      // The same `shown` as the bar's count, so the two never disagree (held slider page too).
      ambient={<AmbientPage count={relocate ? `${shown}/${total}` : null} variant="desktop" />}
    >
      <footer data-testid="bottom-bar" className="flex h-12 items-center gap-2 bg-reading px-2 sm:px-3">
        <Button variant="ghost" size="icon" aria-label="Previous page" disabled={!reader} onClick={(e) => turn(prev, e.detail)}>
          <ChevronLeft />
        </Button>
        <p className="flex w-40 shrink-0 items-baseline gap-1.5 text-xs text-muted-foreground sm:w-60">
          {relocate && (
            <>
              <span data-testid="page-count" className="shrink-0 tabular-nums text-foreground">
                {shown}/{total}
              </span>
              {entry && (
                <>
                  <span aria-hidden>·</span>
                  <span data-testid="chapter-label" className="min-w-0 truncate">
                    {entry.label}
                  </span>
                </>
              )}
            </>
          )}
        </p>
        <Slider
          data-testid="page-slider"
          className="min-w-0 flex-1"
          min={1}
          max={total}
          step={1}
          value={shown}
          disabled={!relocate}
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
          thumbProps={{ "aria-label": "Page", "aria-valuetext": `Page ${shown} of ${total}` }}
        />
        <Button variant="ghost" size="icon" aria-label="Next page" disabled={!reader} onClick={(e) => turn(next, e.detail)}>
          <ChevronRight />
        </Button>
      </footer>
    </BarZone>
  );
}
