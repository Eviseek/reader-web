"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { pageOf } from "@reader/shared";
import { currentTocIndex } from "@/lib/reader/toc";
import { useReaderContext } from "../reader/reader-context";

/** Splits a label "{chapter} — {snippet}" back into its parts (the snippet may be absent). */
function splitLabel(label: string): { chapter: string; snippet: string } {
  const i = label.indexOf(" — ");
  return i < 0 ? { chapter: label, snippet: "" } : { chapter: label.slice(0, i), snippet: label.slice(i + 3) };
}

/**
 * The Bookmarks tab: one card per bookmark, in book order, with chapter, "p. N" and a snippet.
 * Clicking a card jumps there; the trailing × removes it.
 */
export function BookmarkList({
  onJump,
  empty,
}: {
  onJump: (target: { cfi: string } | { charOffset: number }) => void;
  empty: ReactNode;
}) {
  const { book, bookmarks, removeBookmark } = useReaderContext();
  const map = book.pageMap;
  if (bookmarks.length === 0) return empty;

  return (
    <ul data-testid="bookmark-list" className="flex flex-col gap-1 p-2">
      {bookmarks.map((b) => {
        const page = `p. ${pageOf(map, b.charOffset)}`;
        // The TOC is the source of truth for the chapter; the saved label is the fallback.
        const parts = splitLabel(b.label);
        const chapter = map.toc[currentTocIndex(map.toc, b.charOffset)]?.label ?? parts.chapter;
        return (
          <li key={b.id} data-testid="bookmark-entry" className="group flex items-start gap-1 rounded-lg transition-colors hover:bg-muted dark:hover:bg-white/5">
            <button
              type="button"
              onClick={() => onJump(b.locator.cfi ? { cfi: b.locator.cfi } : { charOffset: b.charOffset })}
              className="min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="flex items-baseline justify-between gap-2 text-xs tabular-nums text-muted-foreground">
                <span className="truncate">{chapter}</span>
                <span className="shrink-0">{page}</span>
              </span>
              {parts.snippet && (
                <span className="mt-1 block break-words font-serif text-sm leading-snug">{parts.snippet}</span>
              )}
            </button>
            <button
              type="button"
              aria-label={`Remove bookmark: ${page}`}
              title="Remove bookmark"
              onClick={() => void removeBookmark(b.id)}
              className="mt-1.5 mr-1 flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-black/5 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 dark:hover:bg-white/10"
            >
              <X className="size-4" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
