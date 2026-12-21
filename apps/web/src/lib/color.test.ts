import { describe, expect, it } from "vitest";
import { contrastRatio } from "./color";

describe("contrastRatio (WCAG 2.x)", () => {
  it("black on white is 21:1", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 2);
  });
  it("a colour on itself is 1:1", () => {
    expect(contrastRatio("#ffffff", "#ffffff")).toBe(1);
  });
  it("is symmetric", () => {
    expect(contrastRatio("#e8e6e3", "#5a4a1f")).toBe(contrastRatio("#5a4a1f", "#e8e6e3"));
  });
});
