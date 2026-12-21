"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { Book } from "@reader/shared";
import { Button } from "@/components/ui/button";
import { parseEpub } from "@/lib/reader/import-book";
import { DUPLICATE_MESSAGE, GENERIC_IMPORT_MESSAGE, importErrorMessage } from "@/lib/reader/import-messages";
import { DuplicateBookError, StorageQuotaError, StorageUnavailableError } from "@/lib/store/library-store";
import { useLibraryStore } from "@/lib/store/store-context";
import { BookCard } from "./BookCard";
import { ImportDropzone } from "./ImportDropzone";

type Entry = { book: Book; cover?: Blob; percent: number };

export function LibraryGrid() {
  const store = useLibraryStore();
  // null = still loading, so the empty state doesn't flash before the first read.
  const [entries, setEntries] = useState<Entry[] | null>(null);
  // Set when the library can't be read at all; shown instead of the empty-state invitation.
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<Entry[]> => {
    const books = await store.listBooks();
    return Promise.all(
      books.map(async (book) => {
        const [cover, progress] = await Promise.all([store.getCover(book.id), store.getProgress(book.id)]);
        const total = book.pageMap.totalChars;
        const percent = progress && total > 0 ? Math.min(100, Math.round((progress.charOffset / total) * 100)) : 0;
        return { book, cover, percent };
      }),
    );
  }, [store]);

  const refresh = useCallback(async () => {
    try {
      setEntries(await load());
      setLoadError(null);
    } catch (e) {
      console.error("Failed to load the library", e);
      const known = e instanceof StorageUnavailableError || e instanceof StorageQuotaError;
      setLoadError(known ? importErrorMessage(e) : "Couldn't load your library.");
    }
  }, [load]);

  useEffect(() => {
    // Initial load from IndexedDB; the setState happens after the await, not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const importOne = useCallback(
    async (file: File) => {
      try {
        const { book, cover } = await parseEpub(file);
        if (await store.findBookByHash(book.fileHash)) {
          toast(DUPLICATE_MESSAGE);
          return;
        }
        await store.putBook(book, file, cover);
        await refresh();
      } catch (e) {
        // A second tab (or a fast double drop) can win the race between find and put.
        if (e instanceof DuplicateBookError) {
          toast(DUPLICATE_MESSAGE);
          return;
        }
        const message = importErrorMessage(e);
        if (message === GENERIC_IMPORT_MESSAGE) console.error("Unexpected import failure", e);
        toast.error(message);
      }
    },
    [store, refresh],
  );

  const onFiles = useCallback(
    async (files: File[]) => {
      // Sequential: parsing is memory-heavy and the duplicate check needs the previous put to land.
      for (const file of files) await importOne(file);
    },
    [importOne],
  );

  const onDelete = useCallback(
    async (id: string) => {
      try {
        await store.deleteBook(id);
        await refresh();
      } catch (e) {
        console.error("Failed to delete book", e);
        toast.error("Couldn't delete this book.");
      }
    },
    [store, refresh],
  );

  return (
    <ImportDropzone onFiles={onFiles}>
      {(openPicker) => (
        <main className="mx-auto max-w-5xl px-6 py-10 sm:px-10">
          <header className="mb-10 flex items-center justify-between">
            <h1 className="font-serif text-3xl tracking-tight">Library</h1>
            <Button onClick={openPicker}>Add book</Button>
          </header>
          {loadError && (
            <p role="alert" data-testid="library-error" className="py-24 text-center font-serif text-lg text-destructive">
              {loadError}
            </p>
          )}
          {!loadError && entries?.length === 0 && (
            <p className="py-24 text-center font-serif text-lg text-muted-foreground">
              Your library is empty. Drop an EPUB here or click Add book.
            </p>
          )}
          {!loadError && entries && entries.length > 0 && (
            <ul className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {entries.map(({ book, cover, percent }) => (
                <BookCard key={book.id} book={book} cover={cover} percent={percent} onDelete={onDelete} />
              ))}
            </ul>
          )}
        </main>
      )}
    </ImportDropzone>
  );
}
