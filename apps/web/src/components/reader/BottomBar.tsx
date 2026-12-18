"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { pageOf, pageStartOffset, totalPages } from "@reader/shared";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { tocEntryAt } from "@/lib/reader/toc";
import { BarZone } from "./BarZone";
import { useReaderContext } from "./reader-context";

const first = (v: number | readonly number[]): number => (typeof v === "number" ? v : v[0]);

/**
 * ‹ | 8/500 · Chapter I. | page slider | › (owner decision 3). While auto-hidden (#8), its zone
 * shows only the page count, in the lower-right corner. Pages are virtual, so they never
 * change with the layout. While the slider is dragged, the count and chapter preview the page
 * under the thumb; releasing it (or a keyboard step) jumps to that page's first char.
 *
 * After a slider jump the screen can start a page or two before the target (the count normally
 * follows the first visible char, and a two-page spread holds ~3 virtual pages). The count and
 * slider then keep showing the target page until the reader moves. Otherwise the thumb would
 * snap back, and → on the slider could land on the same spread again and never get past it.
 */
export function BottomBar() {
  const { book, reader, relocate, jump, next, prev, focusBook, sidebar, chrome } = useReaderContext();
  const map = book.pageMap;
  const total = totalPages(map);
  // The page being previewed while dragging; null when not scrubbing.
  const [scrub, setScrub] = useState<number | null>(null);
  // The last slider target and the position it landed on. Cleared by the first relocate to any
  // other position, so a later visit to the same spread (keys, sidebar) shows the real page.
  const [held, setHeld] = useState<{ page: number; offset: number } | null>(null);
  // The slider target whose jump is in flight; the next relocate binds it to where it landed.
  const pending = useRef<number | null>(null);
  // The latest position, for a jump that lands where the reader already was (no relocate).
  const latest = useRef<number | null>(null);
  useEffect(() => {
    if (!reader) return;
    return reader.on("relocate", (e) => {
      latest.current = e.charOffset;
      const page = pending.current;
      pending.current = null;
      setHeld((h) => (page !== null ? { page, offset: e.charOffset } : h && h.offset !== e.charOffset ? null : h));
    });
  }, [reader]);

  const offset = relocate?.charOffset ?? 0;
  const heldPage = held && relocate && held.offset === offset ? held.page : null;
  const shown = scrub ?? heldPage ?? pageOf(map, offset);
  const entry = tocEntryAt(map, scrub === null && heldPage === null ? offset : pageStartOffset(map, shown));

  // A keyboard step keeps focus on the slider, so the user can keep stepping; a pointer
  // commit (drag release, track click) moves it to the book, so Space turns the page.
  const commit = (page: number, focusBook: boolean) => {
    pending.current = page;
    jump({ charOffset: pageStartOffset(map, page) }, { focusBook })
      .then(() => {
        // Assumption (observed, not guaranteed): foliate emits the landing relocate before goTo
        // resolves, and the listener above has already bound the hold. Still pending means no
        // relocate came: the jump stayed on the shown spread, so hold the target there. If the
        // relocate were late instead, it would differ from this offset and clear the hold, so
        // the bar falls back to the real position rather than a wrong held page.
        if (pending.current !== page) return;
        pending.current = null;
        const at = latest.current;
        if (at !== null) setHeld({ page, offset: at });
      })
      .catch((e: unknown) => {
        if (pending.current === page) pending.current = null;
        console.error("Slider jump failed", e);
      })
      // Keep previewing the target until the jump has landed, so the count doesn't flick back.
      .finally(() => setScrub(null));
  };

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
      dimmed={sidebar.open && sidebar.overlay}
      onActivity={chrome.poke}
      onHold={(on) => chrome.hold("zone-bottom", on)}
      ambient={
        // The same `shown` as the bar's count, so the two never disagree (held slider page too).
        <div className="flex h-full items-center justify-end px-4 sm:px-5">
          {relocate && (
            <p data-testid="ambient-page" className="text-xs tabular-nums text-muted-foreground">
              {shown}/{total}
            </p>
          )}
        </div>
      }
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
          onValueChange={(v) => setScrub(first(v))}
          onValueCommitted={(v, details) => commit(first(v), details.reason !== "keyboard")}
          thumbProps={{ "aria-label": "Page", "aria-valuetext": `Page ${shown} of ${total}` }}
        />
        <Button variant="ghost" size="icon" aria-label="Next page" disabled={!reader} onClick={(e) => turn(next, e.detail)}>
          <ChevronRight />
        </Button>
      </footer>
    </BarZone>
  );
}
