import Dexie, { type Table } from "dexie";
import { upgradePageMap, type Book, type Bookmark, type Highlight, type ReadingProgress } from "@reader/shared";
import {
  DuplicateBookError,
  StorageQuotaError,
  StorageUnavailableError,
  type LibraryStore,
} from "./library-store";

export { DuplicateBookError, StorageQuotaError, StorageUnavailableError };

// Blobs are persisted as bytes + MIME type and rebuilt on read: structured
// cloning of Blobs is unreliable in jsdom/fake-indexeddb and in some browsers.
type StoredBlob = { bookId: string; data: ArrayBuffer; type: string };

class ReaderDb extends Dexie {
  books!: Table<Book, string>;
  files!: Table<StoredBlob, string>;
  covers!: Table<StoredBlob, string>;
  progress!: Table<ReadingProgress, string>;
  bookmarks!: Table<Bookmark, string>;
  highlights!: Table<Highlight, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      books: "id, &fileHash",
      files: "bookId",
      covers: "bookId",
      progress: "bookId",
      bookmarks: "id, bookId",
      highlights: "id, bookId",
    });
    // v2: fileHash is no longer unique, so a soft-deleted book (tombstone) can
    // coexist with a re-added copy. Uniqueness among live books is enforced in putBook.
    this.version(2).stores({ books: "id, fileHash" });
    // v3: page maps move to the current page size. Runs once, before any read, so the library, the
    // reader and the sidebar never see a stale map. Positions are char offsets, so they stay valid.
    this.version(3)
      .stores({})
      .upgrade((tx) =>
        tx
          .table("books")
          .toCollection()
          .modify((b) => {
            b.pageMap = upgradePageMap(b.pageMap);
          }),
      );
  }
}

async function toStored(bookId: string, blob: Blob): Promise<StoredBlob> {
  return { bookId, data: await blob.arrayBuffer(), type: blob.type };
}

function fromStored(s: StoredBlob | undefined): Blob | undefined {
  return s ? new Blob([s.data], { type: s.type }) : undefined;
}

function mapError(e: unknown): unknown {
  if (e instanceof DuplicateBookError ||
    e instanceof StorageUnavailableError || e instanceof StorageQuotaError) return e;
  const name = (e as { name?: string } | null)?.name;
  if (name === "QuotaExceededError") return new StorageQuotaError();
  if (
    name === "OpenFailedError" ||
    name === "MissingAPIError" ||
    name === "SecurityError" ||
    name === "InvalidStateError" ||
    name === "VersionError"
  ) {
    return new StorageUnavailableError();
  }
  return e;
}

export function createLocalStore(dbName = "reader"): LibraryStore {
  let db: ReaderDb | undefined;

  // Lazy: nothing touches IndexedDB until the first call, so importing this
  // module (or creating the store) during SSR is safe.
  async function run<T>(fn: (db: ReaderDb) => Promise<T>): Promise<T> {
    try {
      if (typeof indexedDB === "undefined") throw new StorageUnavailableError();
      db ??= new ReaderDb(dbName);
      return await fn(db);
    } catch (e) {
      throw mapError(e);
    }
  }

  const now = () => new Date().toISOString();

  return {
    listBooks: () =>
      run(async (d) => {
        const all = await d.books.toArray();
        return all
          .filter((b) => !b.deletedAt)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }),

    getBook: (id) => run((d) => d.books.get(id)),

    findBookByHash: (hash) =>
      run(async (d) => {
        return d.books
          .where("fileHash")
          .equals(hash)
          .filter((b) => !b.deletedAt)
          .first();
      }),

    putBook: (book, file, cover) =>
      run(async (d) => {
        const storedFile = await toStored(book.id, file);
        const storedCover = cover ? await toStored(book.id, cover) : undefined;
        await d.transaction("rw", [d.books, d.files, d.covers], async () => {
          // Only a LIVE book with this hash is a duplicate. Tombstones are kept
          // (sync must learn about the delete); the new book has its own id.
          const clash = await d.books
            .where("fileHash")
            .equals(book.fileHash)
            .filter((b) => !b.deletedAt && b.id !== book.id)
            .first();
          if (clash) throw new DuplicateBookError();
          await d.books.put(book);
          await d.files.put(storedFile);
          if (storedCover) await d.covers.put(storedCover);
          else await d.covers.delete(book.id);
        });
      }),

    getBookFile: (id) => run(async (d) => fromStored(await d.files.get(id))),
    getCover: (id) => run(async (d) => fromStored(await d.covers.get(id))),

    // The cover is kept (small, and lets a future "trash" view show it).
    deleteBook: (id) =>
      run((d) =>
        d.transaction(
          "rw",
          [d.books, d.files, d.bookmarks, d.highlights],
          async () => {
            const ts = now();
            await d.books.where("id").equals(id).modify((b) => {
              b.deletedAt = ts;
              b.updatedAt = ts;
            });
            await d.files.delete(id);
            const mark = (r: Bookmark | Highlight) => {
              if (!r.deletedAt) {
                r.deletedAt = ts;
                r.updatedAt = ts;
              }
            };
            await d.bookmarks.where("bookId").equals(id).modify(mark);
            await d.highlights.where("bookId").equals(id).modify(mark);
          },
        ),
      ),

    getProgress: (bookId) => run((d) => d.progress.get(bookId)),
    putProgress: (p) => run(async (d) => void (await d.progress.put(p))),

    listBookmarks: (bookId) =>
      run(async (d) => {
        const rows = await d.bookmarks.where("bookId").equals(bookId).toArray();
        return rows
          .filter((b) => !b.deletedAt)
          .sort((a, b) => a.charOffset - b.charOffset);
      }),

    putBookmark: (b) => run(async (d) => void (await d.bookmarks.put(b))),

    deleteBookmark: (id) =>
      run(async (d) => {
        const ts = now();
        await d.bookmarks.update(id, { deletedAt: ts, updatedAt: ts });
      }),

    listHighlights: (bookId) =>
      run(async (d) => {
        const rows = await d.highlights.where("bookId").equals(bookId).toArray();
        return rows
          .filter((h) => !h.deletedAt)
          .sort((a, b) => a.span.start - b.span.start);
      }),

    applyHighlightChanges: (bookId, upserts, removeIds) =>
      run((d) =>
        d.transaction("rw", d.highlights, async () => {
          const ts = now();
          for (const h of upserts) await d.highlights.put({ ...h, bookId });
          for (const id of removeIds) {
            await d.highlights.update(id, { deletedAt: ts, updatedAt: ts });
          }
        }),
      ),
  };
}
