import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PAGE_MAP_VERSION, PAGE_SIZE, type Book, type Bookmark, type Highlight } from "@reader/shared";
import { DuplicateBookError, StorageQuotaError, StorageUnavailableError } from "./library-store";
import { createLocalStore } from "./local-store";

let n = 0;
const names = new WeakMap<object, string>();
const fresh = () => {
  const name = `test-${++n}-${Math.random()}`;
  const s = createLocalStore(name);
  names.set(s, name);
  return s;
};
const dbNameOf = (s: object) => names.get(s)!;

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

  it("re-adding a deleted book keeps the tombstone and its soft-deleted children", async () => {
    const s = fresh();
    await s.putBook(book("a", "h1"), blob("x"));
    await s.putBookmark(bm("m1", "a", 1));
    await s.applyHighlightChanges("a", [hl("h1", "a", 1)], []);
    expect((await s.findBookByHash("h1"))?.id).toBe("a");
    await s.deleteBook("a");
    expect(await s.findBookByHash("h1")).toBeUndefined();
    await s.putBook(book("c", "h1"), blob("y"));
    expect((await s.findBookByHash("h1"))?.id).toBe("c");
    expect((await s.getBook("a"))?.deletedAt).toBeTruthy();
    expect((await s.listBooks()).map((b) => b.id)).toEqual(["c"]);
    // Children of the tombstone are still there, soft-deleted (sync needs them).
    expect(await s.listBookmarks("a")).toEqual([]);
    expect(await s.listHighlights("a")).toEqual([]);
    const raw = await new Dexie(dbNameOf(s)).open();
    expect((await raw.table("bookmarks").get("m1")).deletedAt).toBeTruthy();
    expect((await raw.table("highlights").get("h1")).deletedAt).toBeTruthy();
    raw.close();
  });

  it("still rejects a live duplicate", async () => {
    const s = fresh();
    await s.putBook(book("a", "h1"), blob("x"));
    await expect(s.putBook(book("b", "h1"), blob("y"))).rejects.toBeInstanceOf(DuplicateBookError);
  });

  it("opens a v1 database (unique fileHash index) at v2 and keeps its data", async () => {
    const name = `test-v1-${Math.random()}`;
    const old = new Dexie(name);
    old.version(1).stores({
      books: "id, &fileHash",
      files: "bookId",
      covers: "bookId",
      progress: "bookId",
      bookmarks: "id, bookId",
      highlights: "id, bookId",
    });
    await old.table("books").put(book("a", "h1"));
    await old.table("bookmarks").put(bm("m1", "a", 1));
    old.close();
    const s = createLocalStore(name);
    expect((await s.listBooks()).map((b) => b.id)).toEqual(["a"]);
    expect((await s.listBookmarks("a")).map((b) => b.id)).toEqual(["m1"]);
    await s.deleteBook("a");
    await s.putBook(book("c", "h1"), blob("y"));
    expect((await s.listBooks()).map((b) => b.id)).toEqual(["c"]);
  });

  it("upgrades page maps saved by schema v2", async () => {
    const name = `test-v2-${Math.random()}`;
    const old = new Dexie(name);
    old.version(1).stores({
      books: "id, &fileHash",
      files: "bookId",
      covers: "bookId",
      progress: "bookId",
      bookmarks: "id, bookId",
      highlights: "id, bookId",
    });
    old.version(2).stores({ books: "id, fileHash" });
    const sections = [{ href: "a.xhtml", charCount: 6000, firstChar: 0 }];
    const saved = { ...book("a", "h1"), pageMap: { version: 1, pageSize: 1500, totalChars: 6000, sections, toc: [] } };
    const progress = { bookId: "a", locator: { href: "a.xhtml", progression: 0.5 }, charOffset: 3000, updatedAt: "2026-01-01T00:00:00.000Z" };
    await old.table("books").put(saved);
    await old.table("progress").put(progress);
    await old.table("bookmarks").put(bm("m1", "a", 2999));
    await old.table("highlights").put(hl("h1", "a", 10));
    old.close();

    const s = createLocalStore(name);
    const got = await s.getBook("a");
    expect(got?.pageMap.pageSize).toBe(PAGE_SIZE);
    expect(got?.pageMap.version).toBe(PAGE_MAP_VERSION);
    expect(got?.pageMap.sections).toEqual(sections);
    expect(got?.pageMap.totalChars).toBe(6000);
    expect(await s.getProgress("a")).toEqual(progress);
    expect(await s.listBookmarks("a")).toEqual([bm("m1", "a", 2999)]);
    expect(await s.listHighlights("a")).toEqual([hl("h1", "a", 10)]);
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
