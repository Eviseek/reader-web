import { describe, expect, it } from "vitest";
import type { TocEntry } from "@reader/shared";
import { currentTocIndex } from "./toc";

const e = (charOffset: number): TocEntry => ({ label: `at ${charOffset}`, href: "x", depth: 0, charOffset });
const toc = [e(0), e(100), e(100), e(500)];

describe("currentTocIndex", () => {
  it("is -1 for an empty TOC", () => expect(currentTocIndex([], 10)).toBe(-1));
  it("is -1 before the first entry", () => expect(currentTocIndex([e(50), e(100)], 10)).toBe(-1));
  it("picks the last entry when past the end", () => expect(currentTocIndex(toc, 99999)).toBe(3));
  it("an entry starting exactly here counts", () => expect(currentTocIndex(toc, 500)).toBe(3));
  it("on ties the later entry wins", () => expect(currentTocIndex(toc, 100)).toBe(2));
  it("stays on the entry until the next starts", () => expect(currentTocIndex(toc, 499)).toBe(2));
});
