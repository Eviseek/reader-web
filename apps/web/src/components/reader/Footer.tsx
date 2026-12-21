"use client";

import { pageOf, totalPages } from "@reader/shared";
import { currentTocIndex } from "@/lib/reader/toc";
import { useReaderContext } from "./reader-context";

/** "p. {page} of {total} · {chapter}" in virtual pages, which never change with layout. */
export function Footer() {
  const { book, relocate } = useReaderContext();
  const map = book.pageMap;
  const offset = relocate?.charOffset ?? 0;
  const entry = map.toc[currentTocIndex(map.toc, offset)];

  return (
    <footer
      data-testid="reader-footer"
      className="flex h-9 shrink-0 items-center justify-center px-4 text-xs tabular-nums text-muted-foreground"
    >
      {relocate && (
        <p className="truncate">
          p. {pageOf(map, offset)} of {totalPages(map)}
          {entry && <> · {entry.label}</>}
        </p>
      )}
    </footer>
  );
}
