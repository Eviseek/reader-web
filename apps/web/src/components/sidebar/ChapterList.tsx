"use client";

import { Fragment, useEffect, useRef } from "react";
import { BookOpen } from "lucide-react";
import { pageOf } from "@reader/shared";
import { currentTocIndex } from "@/lib/reader/toc";
import { useReaderContext } from "../reader/reader-context";

/**
 * The chapters from `book.pageMap.toc` (the same list the footer uses) with their virtual
 * page numbers, and a "Current position" row after the entry the reader is in. `touch` makes
 * each row at least 44 px tall (mobile).
 */
export function ChapterList({ onJump, touch = false }: { onJump: (charOffset: number) => void; touch?: boolean }) {
  const { book, relocate } = useReaderContext();
  const map = book.pageMap;
  const offset = relocate?.charOffset ?? 0;
  const current = currentTocIndex(map.toc, offset);

  // Centre the row once, when the list first has a real position. After that, scroll only
  // when the current chapter changes and its row is out of view, so browsing the list by hand
  // isn't undone by every page turn.
  const rowRef = useRef<HTMLLIElement>(null);
  const centered = useRef(false);
  const lastIndex = useRef(current);
  const hasPosition = relocate !== null;
  useEffect(() => {
    const row = rowRef.current;
    if (!row || !hasPosition) return;
    if (!centered.current) {
      centered.current = true;
      lastIndex.current = current;
      row.scrollIntoView({ block: "center" });
      return;
    }
    if (current === lastIndex.current) return;
    lastIndex.current = current;
    const box = row.getBoundingClientRect();
    const view = row.closest("[role=tabpanel]")?.getBoundingClientRect();
    if (view && (box.top < view.top || box.bottom > view.bottom)) row.scrollIntoView({ block: "nearest" });
  }, [current, hasPosition]);

  if (map.toc.length === 0) return <p className="px-4 py-6 text-sm text-muted-foreground">No chapters in this book.</p>;

  const position = (
    <li
      key="current-position"
      ref={rowRef}
      data-testid="current-position"
      // Same height as a chapter row, so the list keeps one rhythm.
      className={`flex items-center gap-2 rounded-md bg-muted px-3 ${touch ? "py-3" : "py-1.5"} text-sm font-medium dark:bg-white/10`}
    >
      <BookOpen className="size-4 shrink-0 text-muted-foreground" />
      <span className="flex-1">Current position</span>
      <span className="text-xs tabular-nums text-muted-foreground">{pageOf(map, offset)}</span>
    </li>
  );

  return (
    <ul data-testid="chapter-list" className="flex flex-col gap-px px-2 py-1">
      {current === -1 && position}
      {map.toc.map((entry, i) => (
        <Fragment key={`${i}-${entry.href}`}>
          <li data-testid="toc-entry">
            <button
              type="button"
              onClick={() => onJump(entry.charOffset)}
              style={{ paddingLeft: 12 + entry.depth * 12 }}
              className={`flex w-full items-baseline gap-3 rounded-md ${touch ? "py-3" : "py-1.5"} pr-3 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 dark:hover:bg-white/5`}
            >
              <span className="min-w-0 flex-1 break-words">{entry.label}</span>
              <span data-testid="toc-page" className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {pageOf(map, entry.charOffset)}
              </span>
            </button>
          </li>
          {i === current && position}
        </Fragment>
      ))}
    </ul>
  );
}
