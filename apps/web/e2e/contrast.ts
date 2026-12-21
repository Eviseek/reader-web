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

/**
 * WCAG 2 contrast ratio of an element's ring (a Tailwind `ring` is a `box-shadow` with a spread)
 * against the page's `--reading` surface, which is what the bars are painted with. 1 when the
 * element has no visible ring.
 */
export async function ringContrast(loc: Locator): Promise<number> {
  const ring = await loc.evaluate((el) => {
    const ctx = new OffscreenCanvas(1, 1).getContext("2d")!;
    const rgb = (css: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 4)];
    };
    // Shadows are separated by commas outside parentheses; the ring is the one with a spread.
    const shadows = getComputedStyle(el).boxShadow.split(/,(?![^(]*\))/);
    for (const shadow of shadows) {
      const colour = shadow.match(/(?:oklch|oklab|lab|lch|color|rgba?|hsla?)\([^)]*\)|#[0-9a-f]+/i)?.[0];
      const spread = shadow.replace(colour ?? "", "").match(/(-?[\d.]+)px/g)?.[3];
      if (!colour || !spread || parseFloat(spread) <= 0) continue;
      const c = rgb(colour);
      if (c[3] > 0) return {
        colour: c.slice(0, 3),
        reading: rgb(getComputedStyle(document.documentElement).getPropertyValue("--reading").trim()).slice(0, 3),
      };
    }
    return null;
  });
  if (!ring) return 1;
  const fg = luminance(ring.colour);
  const bg = luminance(ring.reading);
  return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
}
