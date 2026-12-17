import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Book, Bookmark, Highlight } from "@reader/shared";
import { DuplicateBookError, StorageQuotaError, StorageUnavailableError } from "./library-store";
import { createLocalStore } from "./local-store";

let n = 0;
const fresh = () => createLocalStore(`test-${++n}-${Math.random()}`);

const loc = { spineIndex: 0, cfi: "x" };
const book = (id: string, hash: string, createdAt = "2026-01-01T00:00:00.000Z"): Book => ({
  id,
  title: id,
  author: "A",
  format: "epub",
  fileHash: hash,
  fileSize: 3,
  meta: {},
  pageMap: { version: 1, sections: [], totalChars: 0 } as unknown as Book["pageMap"],
  createdAt,
  updatedAt: createdAt,
});
const bm = (id: string, bookId: string, charOffset: number): Bookmark => ({
  id,
  bookId,
  locator: loc as never,
  charOffset,
  label: id,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
});
const hl = (id: string, bookId: string, start: number): Highlight => ({
  id,
  bookId,
  locator: loc as never,
  span: { start, end: start + 5 },
  text: id,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
});
const blob = (s: string, type = "application/epub+zip") => new Blob([s], { type });

afterEach(() => vi.restoreAllMocks());

describe("local store", () => {
  it("round-trips book, file and cover; lists newest first", async () => {
    const s = fresh();
    await s.putBook(book("a", "h1", "2026-01-01T00:00:00.000Z"), blob("epub-a"), blob("img", "image/png"));
    await s.putBook(book("b", "h2", "2026-02-01T00:00:00.000Z"), blob("epub-b"));
    expect((await s.listBooks()).map((b) => b.id)).toEqual(["b", "a"]);
    const f = await s.getBookFile("a");
    expect(await f!.text()).toBe("epub-a");
    expect(f!.type).toBe("application/epub+zip");
    expect(await (await s.getCover("a"))!.text()).toBe("img");
    expect(await s.getCover("b")).toBeUndefined();
  });

  it("findBookByHash ignores soft-deleted; re-adding same hash works", async () => {
    const s = fresh();
    await s.putBook(book("a", "h1"), blob("x"));
    expect((await s.findBookByHash("h1"))?.id).toBe("a");
    await s.deleteBook("a");
    expect(await s.findBookByHash("h1")).toBeUndefined();
    await s.putBook(book("c", "h1"), blob("y"));
    expect((await s.findBookByHash("h1"))?.id).toBe("c");
    expect(await s.getBook("a")).toBeUndefined();
  });

  it("deleteBook hides book, bookmarks, highlights and drops the file", async () => {
    const s = fresh();
    await s.putBook(book("a", "h1"), blob("x"));
    await s.putBookmark(bm("m1", "a", 1));
    await s.applyHighlightChanges("a", [hl("h1", "a", 1)], []);
    await s.deleteBook("a");
    expect(await s.listBooks()).toEqual([]);
    expect(await s.listBookmarks("a")).toEqual([]);
    expect(await s.listHighlights("a")).toEqual([]);
    expect(await s.getBookFile("a")).toBeUndefined();
    const stored = await s.getBook("a");
    expect(stored?.deletedAt).toBeTruthy();
  });

  it("applyHighlightChanges upserts and soft-removes; sorted by span.start", async () => {
    const s = fresh();
    await s.applyHighlightChanges("a", [hl("x", "a", 50), hl("y", "a", 10)], []);
    await s.applyHighlightChanges("a", [hl("z", "a", 30)], ["x"]);
    expect((await s.listHighlights("a")).map((h) => h.id)).toEqual(["y", "z"]);
  });

  it("listBookmarks sorts by charOffset and excludes deleted", async () => {
    const s = fresh();
    await s.putBookmark(bm("m1", "a", 30));
    await s.putBookmark(bm("m2", "a", 10));
    await s.putBookmark(bm("m3", "a", 20));
    await s.deleteBookmark("m3");
    expect((await s.listBookmarks("a")).map((b) => b.id)).toEqual(["m2", "m1"]);
  });

  it("rejects with StorageUnavailableError when indexedDB is missing", async () => {
    const saved = globalThis.indexedDB;
    // @ts-expect-error simulating a blocked/missing IndexedDB
    delete globalThis.indexedDB;
    try {
      const s = createLocalStore(`test-missing-${Math.random()}`);
      await expect(s.listBooks()).rejects.toBeInstanceOf(StorageUnavailableError);
    } finally {
      globalThis.indexedDB = saved;
    }
  });

  it("maps QuotaExceededError to StorageQuotaError", async () => {
    const s = fresh();
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    await expect(s.putBook(book("a", "h1"), blob("x"))).rejects.toBeInstanceOf(StorageQuotaError);
    await expect(s.putBookmark(bm("m", "a", 1))).rejects.toBeInstanceOf(StorageQuotaError);
  });

  it("rejects a live duplicate hash with DuplicateBookError, library unchanged", async () => {
    const s = fresh();
    await s.putBook(book("a", "h1"), blob("x"));
    await expect(s.putBook(book("b", "h1"), blob("y"))).rejects.toBeInstanceOf(DuplicateBookError);
    expect((await s.listBooks()).map((b) => b.id)).toEqual(["a"]);
    expect(await s.getBookFile("b")).toBeUndefined();
  });

  it("progress round-trips and overwrites", async () => {
    const s = fresh();
    expect(await s.getProgress("a")).toBeUndefined();
    const p = { bookId: "a", locator: loc as never, charOffset: 10, updatedAt: "2026-01-01T00:00:00.000Z" };
    await s.putProgress(p);
    expect(await s.getProgress("a")).toEqual(p);
    await s.putProgress({ ...p, charOffset: 99 });
    expect((await s.getProgress("a"))?.charOffset).toBe(99);
  });
});
