import fs from "node:fs";
import path from "node:path";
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

describe("bookmark group heading colour", () => {
  // The heading sits on the sidebar: oklch(0.985 0 0) = #fafafa in light, #262626 in dark.
  const css = fs.readFileSync(path.resolve(import.meta.dirname, "../app/globals.css"), "utf8");
  const heading = (selector: string) => {
    const body = new RegExp(`(?:^|\\n)${selector.replace(".", "\\.")}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
    return /--group-heading:\s*(#[0-9a-f]{6})\s*;/i.exec(body)?.[1];
  };

  it("group heading is readable on the sidebar", () => {
    const light = heading(":root");
    const dark = heading(".dark");
    expect(light).toBeTruthy();
    expect(dark).toBeTruthy();
    expect(contrastRatio(light!, "#fafafa")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dark!, "#262626")).toBeGreaterThanOrEqual(4.5);
  });
});
