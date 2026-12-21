import { describe, expect, it } from "vitest";
import type { TocEntry } from "@reader/shared";
import { bucketByToc, continuesInto } from "./search-groups";

const e = (charOffset: number): TocEntry => ({ label: `at ${charOffset}`, href: "x", depth: 0, charOffset });
const toc = [e(100), e(500), e(900)];

describe("bucketByToc", () => {
  it("splits matches of one section by the TOC entry each is in, keeping order", () => {
    const items = [{ offset: 50 }, { offset: 120 }, { offset: 130 }, { offset: 600 }];
    expect(bucketByToc(toc, items)).toEqual([
      { tocIndex: -1, items: [{ offset: 50 }] },
      { tocIndex: 0, items: [{ offset: 120 }, { offset: 130 }] },
      { tocIndex: 1, items: [{ offset: 600 }] },
    ]);
  });
  it("is empty for no matches", () => expect(bucketByToc(toc, [])).toEqual([]));
});

describe("continuesInto", () => {
  it("is true when the next section starts inside the same entry", () => expect(continuesInto(toc, 300, 0)).toBe(true));
  it("is false when the next section starts a later entry", () => expect(continuesInto(toc, 500, 0)).toBe(false));
  it("is false when there is no next section", () => expect(continuesInto(toc, undefined, 2)).toBe(false));
});
