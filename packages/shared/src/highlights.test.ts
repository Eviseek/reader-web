import { describe, expect, it } from "vitest";
import { applySelection } from "./highlights";

const H = { id: "h1", span: { start: 10, end: 30 } };
const H2 = { id: "h2", span: { start: 40, end: 50 } };
const H3 = { id: "h3", span: { start: 30, end: 40 } };

describe("applySelection", () => {
  it("creates when nothing exists", () => {
    expect(applySelection([], { start: 0, end: 5 })).toEqual({ create: [{ start: 0, end: 5 }], update: [], remove: [] });
  });
  it("splits when entirely inside", () => {
    expect(applySelection([H], { start: 15, end: 20 })).toEqual({
      create: [{ start: 20, end: 30 }],
      update: [{ id: "h1", span: { start: 10, end: 15 } }],
      remove: [],
    });
  });
  it("removes an exactly covered highlight", () => {
    expect(applySelection([H], { start: 10, end: 30 })).toEqual({ create: [], update: [], remove: ["h1"] });
  });
  it("trims a prefix", () => {
    expect(applySelection([H], { start: 10, end: 20 }).update).toEqual([{ id: "h1", span: { start: 20, end: 30 } }]);
  });
  it("trims a suffix", () => {
    expect(applySelection([H], { start: 20, end: 30 }).update).toEqual([{ id: "h1", span: { start: 10, end: 20 } }]);
  });
  it("merges on partial overlap", () => {
    expect(applySelection([H], { start: 25, end: 40 })).toEqual({
      create: [],
      update: [{ id: "h1", span: { start: 10, end: 40 } }],
      remove: [],
    });
  });
  it("merges when bridging two highlights over plain text", () => {
    expect(applySelection([H, H2], { start: 20, end: 45 })).toEqual({
      create: [],
      update: [{ id: "h1", span: { start: 10, end: 50 } }],
      remove: ["h2"],
    });
  });
  it("removes from both when covered by adjacent highlights", () => {
    expect(applySelection([H, H3], { start: 25, end: 35 })).toEqual({
      create: [],
      update: [
        { id: "h1", span: { start: 10, end: 25 } },
        { id: "h3", span: { start: 35, end: 40 } },
      ],
      remove: [],
    });
  });
  it("treats touching as not overlapping", () => {
    expect(applySelection([H], { start: 30, end: 35 }).create).toEqual([{ start: 30, end: 35 }]);
    expect(applySelection([H], { start: 5, end: 10 }).create).toEqual([{ start: 5, end: 10 }]);
  });
  it("ignores empty or inverted selections", () => {
    const none = { create: [], update: [], remove: [] };
    expect(applySelection([H], { start: 12, end: 12 })).toEqual(none);
    expect(applySelection([H], { start: 20, end: 12 })).toEqual(none);
  });
  it("handles unsorted input", () => {
    expect(applySelection([H2, H], { start: 20, end: 45 })).toEqual({
      create: [],
      update: [{ id: "h1", span: { start: 10, end: 50 } }],
      remove: ["h2"],
    });
  });
});
