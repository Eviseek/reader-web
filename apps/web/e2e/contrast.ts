import type { Locator } from "@playwright/test";

type Rgb = number[];

/**
 * The element's text colour, its own `background-color` and the page's `--reading` surface as sRGB
 * bytes. A canvas resolves any CSS colour (the theme uses oklch, which a computed `rgb()` string
 * would not give). The one place in e2e that does this.
 */
export const resolveColors = (loc: Locator): Promise<{ text: Rgb; own: Rgb; reading: Rgb }> =>
  loc.evaluate((el) => {
    const ctx = new OffscreenCanvas(1, 1).getContext("2d")!;
    const rgb = (css: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    const style = getComputedStyle(el);
    return {
      text: rgb(style.color),
      own: rgb(style.backgroundColor),
      reading: rgb(getComputedStyle(document.documentElement).getPropertyValue("--reading").trim()),
    };
  });

const luminance = (c: Rgb) => {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * WCAG 2 contrast ratio of the element's text colour against a background: the element's own
 * `background-color` (`"own"`) or the page's `--reading` surface (`"reading"`).
 */
export async function textContrast(loc: Locator, background: "own" | "reading"): Promise<number> {
  const colors = await resolveColors(loc);
  const fg = luminance(colors.text);
  const bg = luminance(colors[background]);
  return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
}
