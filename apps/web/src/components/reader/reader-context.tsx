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
  /** Turns one screen page. Errors are logged. */
  next(): void;
  prev(): void;
  /** Moves keyboard focus to the book area, so the page keys (Space included) turn pages. */
  focusBook(): void;
  /** Adds or removes the bookmark on the page `relocate` describes. Errors show as a toast. */
  toggleBookmark(): Promise<void>;
  /** Removes one bookmark by id. Errors show as a toast. */
  removeBookmark(id: string): Promise<void>;
  /**
   * Whether the sidebar is shown right now: the saved `sidebarOpen` setting. Below 768 px
   * (`narrow`) there is no sidebar (the mobile contents view replaces it), so it is never open.
   */
  sidebar: { open: boolean; toggle(): void; close(): void; /** Laid over the page with a backdrop. */ overlay: boolean; /** An overlay sidebar is sliding out: its backdrop is still fading. */ leaving: boolean };
  /**
   * Auto-hide of the bars and the overlay sidebar (#8), on while the sidebar is unpinned, and
   * never on a phone (owner decision 0). `poke` is for the bar zones only (pointer activity
   * there); `hold` keeps everything shown while its reason is on (pointer or keyboard focus in a
   * bar or the overlay sidebar, a menu). `hideNow` hides the bars at once (the mobile ✕); a later
   * poke from a bar zone, or `show`, shows them. `toggle` is the phone's middle tap (#22).
   */
  chrome: {
    visible: boolean;
    poke(): void;
    hold(reason: string, on: boolean): void;
    hideNow(): void;
    show(): void;
    toggle(): void;
  };
  /** The viewport is below 768 px: the mobile bars and contents view instead of the desktop ones. */
  narrow: boolean;
};

export const ReaderContext = createContext<ReaderContextValue | null>(null);

/** The active reader and position. Only valid inside ReaderView. */
export function useReaderContext(): ReaderContextValue {
  const value = useContext(ReaderContext);
  if (!value) throw new Error("useReaderContext must be used inside <ReaderView>");
  return value;
}
