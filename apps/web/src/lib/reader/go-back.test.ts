import { describe, expect, it } from "vitest";
import { jumpMoved, nextReturnPoint, type ReturnPoint } from "./go-back";

const at = (charOffset: number): ReturnPoint => ({ locator: { href: "a.xhtml", progression: 0 }, charOffset });

describe("nextReturnPoint", () => {
  it("takes the current position when there is no return point", () => {
    expect(nextReturnPoint(null, false, at(100))).toEqual(at(100));
  });
  it("keeps the first point while the pill is still visible", () => {
    expect(nextReturnPoint(at(100), true, at(900))).toEqual(at(100));
  });
  it("takes the current position once the pill is gone", () => {
    expect(nextReturnPoint(at(100), false, at(900))).toEqual(at(900));
  });
  it("is null when the position is unknown", () => {
    expect(nextReturnPoint(null, false, null)).toBeNull();
    expect(nextReturnPoint(at(100), false, null)).toBeNull();
  });
});

describe("jumpMoved", () => {
  it("is true when the offset changed", () => {
    expect(jumpMoved(at(100), at(900))).toBe(true);
  });
  it("is false when goTo resolved without moving (no pill, return point untouched)", () => {
    expect(jumpMoved(at(100), at(100))).toBe(false);
  });
  it("is false when a position is unknown", () => {
    expect(jumpMoved(null, at(100))).toBe(false);
    expect(jumpMoved(at(100), null)).toBe(false);
  });
});
