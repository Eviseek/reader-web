import { describe, expect, it } from "vitest";
import { type Bookmark, type PageMap } from "@reader/shared";
import { bookmarkLabel, bookmarksOnPage, groupBookmarksByChapter, isPageBookmarked, pageSnippet } from "./bookmarks";

const bm = (id: string, charOffset: number, deletedAt?: string): Bookmark => ({
  id,
  bookId: "b",
  locator: { href: "c" },
  charOffset,
  label: "",
  createdAt: "x",
  updatedAt: "x",
  deletedAt,
});

describe("isPageBookmarked", () => {
  const list = [bm("a", 1000)];
  it("in window: [start, end), end exclusive", () => {
    expect(isPageBookmarked(list, 1000, 1800)).toBe(true);
    expect(isPageBookmarked([bm("a", 1799)], 1000, 1800)).toBe(true);
    expect(isPageBookmarked([bm("a", 1800)], 1000, 1800)).toBe(false);
    expect(isPageBookmarked([bm("a", 999)], 1000, 1800)).toBe(false);
  });
  it("empty screen still matches its start", () => {
    expect(isPageBookmarked([bm("a", 500)], 500, 500)).toBe(true);
    expect(isPageBookmarked([bm("a", 501)], 500, 500)).toBe(false);
  });
  it("deleted bookmarks never match", () => {
    expect(isPageBookmarked([bm("d", 1000, "2026-01-01")], 1000, 1800)).toBe(false);
  });
  it("bookmarksOnPage returns every match", () => {
    expect(bookmarksOnPage([bm("a", 10), bm("b", 20), bm("c", 5000)], 0, 100).map((b) => b.id)).toEqual(["a", "b"]);
  });
});

describe("labels", () => {
  const map = { toc: [{ label: "Chapter I.", href: "h", charOffset: 100 }] } as unknown as PageMap;
  it("joins the chapter and the first 60 chars of page text", () => {
    const text = "It is a truth   universally\nacknowledged, that a single man in possession of a good fortune";
    expect(bookmarkLabel(map, 200, text)).toBe(`Chapter I. — ${pageSnippet(text)}`);
    expect(pageSnippet(text)).toBe("It is a truth universally acknowledged, that a single man in…");
  });
  it("leaves out a missing part", () => {
    expect(bookmarkLabel(map, 0, "Hello")).toBe("Hello");
    expect(bookmarkLabel(map, 200, undefined)).toBe("Chapter I.");
  });
});

describe("groupBookmarksByChapter", () => {
  const map = {
    toc: [
      { label: "One", href: "a", depth: 0, charOffset: 100 },
      { label: "Two", href: "b", depth: 0, charOffset: 1000 },
      { label: "Three", href: "c", depth: 0, charOffset: 2000 },
    ],
  } as unknown as PageMap;
  it("groups by TOC entry in book order", () => {
    const groups = groupBookmarksByChapter(map, [bm("a", 150), bm("b", 300), bm("c", 2500)]);
    expect(groups.map((g) => g.label)).toEqual(["One", "Three"]);
    expect(groups.map((g) => g.bookmarks.length)).toEqual([2, 1]);
  });
  it('puts bookmarks before the first TOC entry under "Beginning", first', () => {
    const groups = groupBookmarksByChapter(map, [bm("a", 10), bm("b", 1500)]);
    expect(groups.map((g) => g.label)).toEqual(["Beginning", "Two"]);
  });
  it("returns [] for no bookmarks", () => {
    expect(groupBookmarksByChapter(map, [])).toEqual([]);
  });
});
