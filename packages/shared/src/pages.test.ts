import { describe, expect, it } from "vitest";
import { absoluteOffset, pageOf, pageStartOffset, sectionIndexOf, totalPages, upgradePageMap } from "./pages";
import { PAGE_MAP_VERSION, PAGE_SIZE, type PageMap } from "./types";

const map: PageMap = {
  version: 1,
  pageSize: 1500,
  totalChars: 6000,
  sections: [
    { href: "a.xhtml", charCount: 2000, firstChar: 0 },
    { href: "b.xhtml", charCount: 4000, firstChar: 2000 },
  ],
  toc: [],
};

describe("pageOf", () => {
  it("maps offsets to 1-based pages", () => {
    expect(pageOf(map, 0)).toBe(1);
    expect(pageOf(map, 1499)).toBe(1);
    expect(pageOf(map, 1500)).toBe(2);
    expect(pageOf(map, 5999)).toBe(4);
  });
  it("clamps to the last page", () => {
    expect(pageOf(map, 99999)).toBe(4);
  });
});

describe("totalPages", () => {
  it("counts pages", () => {
    expect(totalPages(map)).toBe(4);
  });
  it("empty book still has page 1", () => {
    expect(totalPages({ ...map, totalChars: 0 })).toBe(1);
  });
});

describe("pageStartOffset", () => {
  const PAGE_SIZE = map.pageSize;
  const total = totalPages(map);
  it("page 1 starts at 0", () => {
    expect(pageStartOffset(map, 1)).toBe(0);
  });
  it("later pages start a whole number of pages in", () => {
    expect(pageStartOffset(map, 3)).toBe(2 * PAGE_SIZE);
  });
  it("clamps below page 1", () => {
    expect(pageStartOffset(map, 0)).toBe(0);
  });
  it("clamps past the last page to its start", () => {
    expect(pageStartOffset(map, total + 5)).toBe((total - 1) * PAGE_SIZE);
  });
  it("round-trips with pageOf", () => {
    for (const n of [1, 2, total]) expect(pageOf(map, pageStartOffset(map, n))).toBe(n);
  });
});

describe("absoluteOffset", () => {
  it("adds the section start", () => {
    expect(absoluteOffset(map, "b.xhtml", 10)).toBe(2010);
  });
  it("ignores the fragment", () => {
    expect(absoluteOffset(map, "b.xhtml#ch2", 10)).toBe(2010);
  });
  it("throws on unknown href", () => {
    expect(() => absoluteOffset(map, "zzz.xhtml", 0)).toThrow();
  });
});

describe("sectionIndexOf", () => {
  it("finds a href", () => {
    expect(sectionIndexOf(map, "b.xhtml")).toBe(1);
  });
  it("ignores the fragment", () => {
    expect(sectionIndexOf(map, "a.xhtml#top")).toBe(0);
  });
  it("returns -1 when missing", () => {
    expect(sectionIndexOf(map, "zzz.xhtml")).toBe(-1);
  });
});

describe("upgradePageMap", () => {
  it("moves a version-1 map to the current page size and keeps the counted text", () => {
    const old: PageMap = { ...map, version: 1, pageSize: 1500 };
    const up = upgradePageMap(old);
    expect(up.version).toBe(PAGE_MAP_VERSION);
    expect(up.pageSize).toBe(PAGE_SIZE);
    expect(up.sections).toEqual(old.sections);
    expect(up.toc).toEqual(old.toc);
    expect(up.totalChars).toBe(old.totalChars);
  });
  it("returns a current map as the same object", () => {
    const current: PageMap = { ...map, version: PAGE_MAP_VERSION, pageSize: PAGE_SIZE };
    expect(upgradePageMap(current)).toBe(current);
  });
});
