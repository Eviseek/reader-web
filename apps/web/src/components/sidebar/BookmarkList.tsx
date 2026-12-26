"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { pageOf } from "@reader/shared";
import { groupBookmarksByChapter } from "@/lib/reader/bookmarks";
import { tocEntryAt } from "@/lib/reader/toc";
import { useReaderContext } from "../reader/reader-context";

/**
 * The snippet part of a saved label "{chapter} — {snippet}". A label without the separator is
 * either just the chapter or just the snippet (the label leaves out a missing part).
 */
function snippetOf(label: string, chapter: string | undefined): string {
  const i = label.indexOf(" — ");
  if (i >= 0) return label.slice(i + 3);
  return label === chapter ? "" : label;
}

/**
 * The Bookmarks tab: bookmarks in book order, grouped under a heading per chapter; each entry shows
 * "p. N" and a snippet. Clicking an entry jumps there; the trailing × removes it. `touch` makes
 * the entry and its × at least 44×44 (mobile).
 */
export function BookmarkList({
  onJump,
  empty,
  touch = false,
}: {
  onJump: (target: { cfi: string } | { charOffset: number }) => void;
  empty: ReactNode;
  touch?: boolean;
}) {
  const { book, bookmarks, removeBookmark } = useReaderContext();
  const map = book.pageMap;
  if (bookmarks.length === 0) return empty;

  return (
    <div data-testid="bookmark-list" className="flex flex-col gap-3 p-2">
      {groupBookmarksByChapter(map, bookmarks).map((group, gi) => (
        <section
          key={`${gi}-${group.label}`}
          data-testid="bookmark-group"
          className="not-first:border-t not-first:border-border/60 not-first:pt-3"
        >
          <h3 className="px-2.5 pb-1 text-xs font-medium text-group-heading">{group.label}</h3>
          <ul className="flex flex-col gap-1">
            {group.bookmarks.map((b) => {
              const page = `p. ${pageOf(map, b.charOffset)}`;
              // The TOC is the source of truth for the chapter; the saved label is the fallback.
              const snippet = snippetOf(b.label, tocEntryAt(map, b.charOffset)?.label);
              return (
                <li key={b.id} data-testid="bookmark-entry" className="group flex items-start gap-1 rounded-lg transition-colors hover:bg-muted dark:hover:bg-white/5">
                  <button
                    type="button"
                    onClick={() => onJump(b.locator.cfi ? { cfi: b.locator.cfi } : { charOffset: b.charOffset })}
                    className={`min-w-0 flex-1 ${touch ? "min-h-11 " : ""}rounded-lg px-2.5 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50`}
                  >
                    <span className="block text-xs tabular-nums text-muted-foreground">{page}</span>
                    {snippet && <span className="mt-1 block break-words font-serif text-sm leading-snug">{snippet}</span>}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove bookmark: ${page}`}
                    title="Remove bookmark"
                    onClick={() => void removeBookmark(b.id)}
                    // 44 px and flush to the row's corner with `touch`; 24 px and inset on desktop.
                    className={`${touch ? "flex size-11" : "mt-1.5 mr-1 flex size-6"} shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-black/5 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 dark:hover:bg-white/10`}
                  >
                    <X className="size-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
