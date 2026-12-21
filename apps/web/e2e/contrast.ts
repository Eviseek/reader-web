import type { Locator } from "@playwright/test";

/**
 * WCAG 2 contrast ratio of the element's text colour against a background: the element's own
 * `background-color` (`"own"`) or the page's `--reading` surface (`"reading"`). A canvas resolves
 * any CSS colour (the theme uses oklch, which a computed `rgb()` string would not give) to sRGB.
 */
export const textContrast = (loc: Locator, background: "own" | "reading") =>
  loc.evaluate((el, bgSource) => {
    const ctx = new OffscreenCanvas(1, 1).getContext("2d")!;
    const rgb = (css: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    const lum = (c: number[]) => {
      const [r, g, b] = c.map((v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const fg = lum(rgb(getComputedStyle(el).color));
    const bgCss =
      bgSource === "own"
        ? getComputedStyle(el).backgroundColor
        : getComputedStyle(document.documentElement).getPropertyValue("--reading").trim();
    const bg = lum(rgb(bgCss));
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
  }, background);
