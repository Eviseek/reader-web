import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "../../color";
import { HIGHLIGHT, THEME_COLORS } from "./styles";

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

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

describe("bookmark marker", () => {
  // WCAG 1.4.11: a meaningful graphic needs 3:1 against its background. Tailwind red-600 / red-400.
  const MARKER = { light: "#dc2626", dark: "#f87171" };
  for (const theme of ["light", "dark"] as const) {
    it(`${theme}: marker red against the page colour has contrast >= 3`, () => {
      expect(contrastRatio(MARKER[theme], THEME_COLORS[theme].background)).toBeGreaterThanOrEqual(3);
    });
  }
});

describe("highlight keeps the text colour", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`${theme}: text over the highlight has contrast >= 4.5`, () => {
      expect(contrastRatio(THEME_COLORS[theme].text, HIGHLIGHT[theme].color)).toBeGreaterThanOrEqual(4.5);
    });
  }

  // lighten keeps the brighter of (text, highlight) per channel: text wins if highlight <= text.
  it("dark: every highlight channel is <= the text channel, and the blend is lighten", () => {
    const h = channels(HIGHLIGHT.dark.color);
    channels(THEME_COLORS.dark.text).forEach((t, i) => expect(h[i]).toBeLessThanOrEqual(t));
    expect(HIGHLIGHT.dark.blendMode).toBe("lighten");
  });

  it("light: every highlight channel is >= the text channel, and the blend is darken", () => {
    const h = channels(HIGHLIGHT.light.color);
    channels(THEME_COLORS.light.text).forEach((t, i) => expect(h[i]).toBeGreaterThanOrEqual(t));
    expect(HIGHLIGHT.light.blendMode).toBe("darken");
  });
});
