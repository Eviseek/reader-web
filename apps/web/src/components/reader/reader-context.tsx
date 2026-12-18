"use client";

import { createContext, useContext } from "react";
import type { Book, Bookmark, Highlight, Locator } from "@reader/shared";
import type { Reader, RelocateEvent } from "@/lib/reader/reader";

export type ReaderContextValue = {
  /** The book record from the library store (page map, metadata). */
  book: Book;
  /** The open reader; null until the book has been parsed and attached. */
  reader: Reader | null;
  /** What foliate parsed from the file (TOC, section hrefs); null until open. */
  /** The latest position; null until the first page is shown. */
  relocate: RelocateEvent | null;
  /** The book's live highlights, sorted by position. */
  highlights: Highlight[];
  /** The book's live bookmarks, sorted by position. */
  bookmarks: Bookmark[];
  /**
   * Goes to a position chosen in the UI (sidebar, search, slider), then focuses the book area
   * so Space turns the page instead of pressing the control again. `focusBook: false` keeps
   * focus where it is (slider keyboard steps). Rejects if the jump fails.
   */
  jump(target: Locator | { charOffset: number } | { cfi: string }, options?: { focusBook?: boolean }): Promise<void>;
  /** Adds or removes the bookmark on the page `relocate` describes. Errors show as a toast. */
  toggleBookmark(): Promise<void>;
  /** Removes one bookmark by id. Errors show as a toast. */
  removeBookmark(id: string): Promise<void>;
  /**
   * Whether the sidebar is shown right now. Below 768 px it starts closed on every load and
   * its state is not saved; on wider screens it follows the saved `sidebarOpen` setting.
   */
  sidebar: { open: boolean; toggle(): void; close(): void };
};

export const ReaderContext = createContext<ReaderContextValue | null>(null);

/** The active reader and position. Only valid inside ReaderView. */
export function useReaderContext(): ReaderContextValue {
  const value = useContext(ReaderContext);
  if (!value) throw new Error("useReaderContext must be used inside <ReaderView>");
  return value;
}
