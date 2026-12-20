"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Bookmark, PageMap } from "@reader/shared";
import { useLibraryStore } from "@/lib/store/store-context";
import { bookmarkLabel, bookmarksOnPage } from "./bookmarks";
import type { RelocateEvent } from "./reader";

/**
 * The book's bookmarks: loads them and toggles the current page. Toggles run one at a time,
 * in order, and a failed one is reported and never blocks the next.
 */
export function useBookmarks(
  bookId: string,
  pageMap: PageMap,
): { bookmarks: Bookmark[]; toggleBookmark(at: RelocateEvent | null): Promise<void>; removeBookmark(id: string): Promise<void> } {
  const store = useLibraryStore();
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const current = useRef<Bookmark[]>([]);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const loadFailed = useRef(false);

  useEffect(() => {
    let cancelled = false;
    loadFailed.current = false;
    current.current = [];
    queue.current = store.listBookmarks(bookId).then(
      (bs) => {
        if (cancelled) return;
        current.current = bs;
        setBookmarks(bs);
      },
      (e: unknown) => {
        if (cancelled) return;
        console.error("Failed to load bookmarks", e);
        // Toggling on unknown data could add a duplicate or miss an existing bookmark.
        loadFailed.current = true;
        toast.error("Couldn't load bookmarks.");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [store, bookId]);

  const enqueue = useCallback((action: () => Promise<void>, failure: string) => {
    const run = queue.current.then(async () => {
      if (loadFailed.current) {
        toast.error(failure);
        return;
      }
      try {
        await action();
      } catch (err) {
        console.error(failure, err);
        toast.error(failure);
      }
    });
    // The queue's tail must never reject, or every later action would be skipped silently.
    queue.current = run.catch(() => {});
    return run;
  }, []);

  const toggleBookmark = useCallback(
    (at: RelocateEvent | null) =>
      enqueue(async () => {
        if (!at) return;
        const onPage = bookmarksOnPage(current.current, at.charOffset, at.endCharOffset);
        if (onPage.length > 0) {
          for (const b of onPage) await store.deleteBookmark(b.id);
          const gone = new Set(onPage.map((b) => b.id));
          current.current = current.current.filter((b) => !gone.has(b.id));
        } else {
          const now = new Date().toISOString();
          const bookmark: Bookmark = {
            id: crypto.randomUUID(),
            bookId,
            locator: at.locator,
            charOffset: at.charOffset,
            label: bookmarkLabel(pageMap, at.charOffset, at.locator.text?.after),
            createdAt: now,
            updatedAt: now,
          };
          await store.putBookmark(bookmark);
          current.current = [...current.current, bookmark].sort((a, b) => a.charOffset - b.charOffset);
        }
        setBookmarks(current.current);
      }, "Couldn't save the bookmark."),
    [store, bookId, pageMap, enqueue],
  );

  const removeBookmark = useCallback(
    (id: string) =>
      enqueue(async () => {
        await store.deleteBookmark(id);
        current.current = current.current.filter((b) => b.id !== id);
        setBookmarks(current.current);
      }, "Couldn't remove the bookmark."),
    [store, enqueue],
  );

  return { bookmarks, toggleBookmark, removeBookmark };
}
