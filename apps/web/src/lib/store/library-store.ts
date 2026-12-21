import type { Book, Bookmark, Highlight, ReadingProgress } from "@reader/shared";

/** IndexedDB is missing or blocked (e.g. Firefox private mode). */
export class StorageUnavailableError extends Error {
  constructor(message = "Local storage is unavailable in this browser.") {
    super(message);
    this.name = "StorageUnavailableError";
  }
}

/** The browser refused a write because storage is full. */
export class StorageQuotaError extends Error {
  constructor(message = "Not enough storage space to save this.") {
    super(message);
    this.name = "StorageQuotaError";
  }
}

/** A live (non-deleted) book with the same fileHash already exists. */
export class DuplicateBookError extends Error {
  constructor(message = "This book is already in your library.") {
    super(message);
    this.name = "DuplicateBookError";
  }
}

export interface LibraryStore {
  /** Non-deleted books, newest first. */
  listBooks(): Promise<Book[]>;
  getBook(id: string): Promise<Book | undefined>;
  /** Non-deleted books only. */
  findBookByHash(hash: string): Promise<Book | undefined>;
  /** Rejects with DuplicateBookError if a live book with the same fileHash (and another id) exists. */
  putBook(book: Book, file: Blob, cover?: Blob): Promise<void>;
  getBookFile(id: string): Promise<Blob | undefined>;
  getCover(id: string): Promise<Blob | undefined>;
  /** Soft-deletes the book and its bookmarks/highlights; drops the file blob. */
  deleteBook(id: string): Promise<void>;
  getProgress(bookId: string): Promise<ReadingProgress | undefined>;
  putProgress(p: ReadingProgress): Promise<void>;
  /** Sorted by charOffset. */
  listBookmarks(bookId: string): Promise<Bookmark[]>;
  putBookmark(b: Bookmark): Promise<void>;
  deleteBookmark(id: string): Promise<void>;
  /** Sorted by span.start. */
  listHighlights(bookId: string): Promise<Highlight[]>;
  /** Upserts and soft-removes in one transaction. */
  applyHighlightChanges(
    bookId: string,
    upserts: Highlight[],
    removeIds: string[],
  ): Promise<void>;
}
