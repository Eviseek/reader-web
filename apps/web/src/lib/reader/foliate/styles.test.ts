import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { THEME_COLORS } from "./styles";

/** Body of the first top-level CSS block whose selector is exactly `selector`. */
function block(css: string, selector: string): string {
  const m = new RegExp(`(?:^|\\n)${selector.replace(".", "\\.")}\\s*\\{([^}]*)\\}`).exec(css);
  return m?.[1] ?? "";
}
const reading = (body: string) => /--reading:\s*(#[0-9a-f]{6})\s*;/i.exec(body)?.[1];

describe("app reading colour", () => {
  // The page colour exists twice (CSS for the app chrome, TS for the book iframe).
  // If they drift apart, a visible band appears between the bars and the page.
  it("app reading colour equals the book page colour", () => {
    const css = fs.readFileSync(path.resolve(import.meta.dirname, "../../../app/globals.css"), "utf8");
    expect(reading(block(css, ":root"))?.toLowerCase()).toBe(THEME_COLORS.light.background);
    expect(reading(block(css, ".dark"))?.toLowerCase()).toBe(THEME_COLORS.dark.background);
  });

  // Hover/focus highlights use --accent and --muted; on a #262626 menu or sidebar they must show.
  it("dark hover and focus colours differ from the dark surfaces", () => {
    const css = fs.readFileSync(path.resolve(import.meta.dirname, "../../../app/globals.css"), "utf8");
    const dark = block(css, ".dark");
    const get = (name: string) => new RegExp(`--${name}:\\s*([^;]+);`).exec(dark)?.[1]?.trim();
    for (const highlight of ["accent", "muted", "sidebar-accent"])
      for (const surface of ["popover", "card", "sidebar"]) {
        expect(get(highlight)).toBeTruthy();
        expect(get(highlight)).not.toBe(get(surface));
      }
  });
});
