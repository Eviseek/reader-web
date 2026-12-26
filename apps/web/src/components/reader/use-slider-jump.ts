"use client";

import { useEffect, useRef, useState } from "react";
import type { Slider } from "@base-ui/react/slider";
import { pageOf, pageStartOffset, totalPages } from "@reader/shared";
import { useReaderContext } from "./reader-context";

const first = (v: number | readonly number[]): number => (typeof v === "number" ? v : v[0]);

type Handler<K extends "onValueChange" | "onValueCommitted"> = NonNullable<Slider.Root.Props[K]>;

/**
 * The page slider's state and handlers, shared by the desktop `BottomBar` and the phone's progress
 * panel (#20). While the slider is dragged, `shown` previews the page under the thumb; releasing
 * it (or a keyboard step) jumps to that page's first char.
 *
 * After a slider jump the screen can start a page or two before the target (the count normally
 * follows the first visible char, and a two-page spread holds ~3 virtual pages). `shown` then
 * keeps the target page until the reader moves. Otherwise the thumb would snap back, and → on the
 * slider could land on the same spread again and never get past it.
 *
 * - `shown`: the page the count and the thumb show.
 * - `at`: the char offset `shown` stands for: the reader's position, or the start of a previewed
 *   or held page. For the chapter label and the percent.
 */
export function useSliderJump(): {
  shown: number;
  total: number;
  at: number;
  onValueChange: Handler<"onValueChange">;
  onValueCommitted: Handler<"onValueCommitted">;
} {
  const { book, reader, relocate, jump } = useReaderContext();
  const map = book.pageMap;
  const total = totalPages(map);
  // The page being previewed while dragging; null when not scrubbing.
  const [scrub, setScrub] = useState<number | null>(null);
  // The last slider target and the position it landed on. Cleared by the first relocate to any
  // other position, so a later visit to the same spread (keys, sidebar) shows the real page.
  const [held, setHeld] = useState<{ page: number; offset: number } | null>(null);
  // The slider target whose jump is in flight; when the jump resolves, it is held where it landed.
  const pending = useRef<number | null>(null);
  // The latest position: where an in-flight jump has got to so far.
  const latest = useRef<number | null>(null);
  useEffect(() => {
    if (!reader) return;
    return reader.on("relocate", (e) => {
      latest.current = e.charOffset;
      // While a jump is in flight its relocates bind nothing: a jump into another section can
      // relocate more than once (first an intermediate position, then the landing), and the one
      // right after a commit can even repeat the previous position. The jump binds on resolving.
      if (pending.current !== null) return;
      setHeld((h) => (h && h.offset !== e.charOffset ? null : h));
    });
  }, [reader]);

  const offset = relocate?.charOffset ?? 0;
  const heldPage = held && relocate && held.offset === offset ? held.page : null;
  const shown = scrub ?? heldPage ?? pageOf(map, offset);
  const at = scrub === null && heldPage === null ? offset : pageStartOffset(map, shown);

  // A keyboard step keeps focus on the slider, so the user can keep stepping; a pointer
  // commit (drag release, track click) moves it to the book, so Space turns the page.
  const commit = (page: number, focusBook: boolean) => {
    pending.current = page;
    jump({ charOffset: pageStartOffset(map, page) }, { focusBook })
      .then(() => {
        // Assumption (observed, not guaranteed): foliate emits the landing relocate before goTo
        // resolves, so `latest` is where the jump landed (or where the reader already was, if it
        // stayed on the shown spread). Hold the target there. If the landing relocate were late
        // instead, it would differ from this offset and clear the hold, so the bar falls back to
        // the real position rather than a wrong held page. A newer commit supersedes this one.
        if (pending.current !== page) return;
        pending.current = null;
        const now = latest.current;
        if (now !== null) setHeld({ page, offset: now });
      })
      .catch((e: unknown) => {
        if (pending.current === page) pending.current = null;
        console.error("Slider jump failed", e);
      })
      // Keep previewing the target until the jump has landed, so the count doesn't flick back.
      .finally(() => setScrub(null));
  };

  return {
    shown,
    total,
    at,
    onValueChange: (v) => setScrub(first(v)),
    onValueCommitted: (v, details) => commit(first(v), details.reason !== "keyboard"),
  };
}
