"use client";

import type { CSSProperties, ReactNode } from "react";
import { pageOf, type Highlight } from "@reader/shared";
import { HIGHLIGHT } from "@/lib/reader/foliate/styles";
import { tocEntryAt } from "@/lib/reader/toc";
import { useReaderContext } from "../reader/reader-context";

/** Longest snippet shown on a card. */
export const SNIPPET_MAX = 140;

export function snippet(text: string): string {
  return text.length <= SNIPPET_MAX ? text : `${text.slice(0, SNIPPET_MAX - 1).trimEnd()}…`;
}

/**
 * The Highlights tab: one card per highlight, in book order, with the snippet and
 * "Chapter label · p. N". Clicking a card goes to the highlight. `touch` makes each card at least
 * 44 px tall (mobile).
 */
export function HighlightList({
  onJump,
  empty,
  touch = false,
}: {
  onJump: (target: { cfi: string } | { charOffset: number }) => void;
  empty: ReactNode;
  touch?: boolean;
}) {
  const { book, highlights } = useReaderContext();
  const map = book.pageMap;
  if (highlights.length === 0) return empty;

  const meta = (h: Highlight) => {
    const entry = tocEntryAt(map, h.span.start);
    const page = `p. ${pageOf(map, h.span.start)}`;
    return entry ? `${entry.label} · ${page}` : page;
  };

  return (
    <ul data-testid="highlight-list" className="flex flex-col gap-2 p-2">
      {highlights.map((h) => (
        <li key={h.id}>
          <button
            type="button"
            data-testid="highlight-card"
            // The CFI points at the highlight itself; the span's offset is the fallback.
            onClick={() => onJump(h.locator.cfi ? { cfi: h.locator.cfi } : { charOffset: h.span.start })}
            className={`flex w-full ${touch ? "min-h-11 " : ""}gap-2.5 rounded-lg px-2.5 py-2 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 dark:hover:bg-white/5`}
          >
            <span
              aria-hidden
              className="w-1 shrink-0 self-stretch rounded-full bg-(--hl-light) dark:bg-(--hl-dark)"
              style={{ "--hl-light": HIGHLIGHT.light.color, "--hl-dark": HIGHLIGHT.dark.color } as CSSProperties}
            />
            <span className="min-w-0 flex-1">
              <span data-testid="highlight-text" className="block break-words font-serif text-sm leading-snug">
                {snippet(h.text)}
              </span>
              <span className="mt-1 block truncate text-xs tabular-nums text-muted-foreground">{meta(h)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
