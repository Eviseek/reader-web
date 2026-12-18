import type { Page } from "@playwright/test";

type Rgb = [number, number, number];

/**
 * The brightest and darkest pixel (by luminance) inside `clip`, read from a real screenshot, so it
 * sees what the user sees, including blend modes inside the book iframe.
 */
export async function extremes(
  page: Page,
  clip: { x: number; y: number; width: number; height: number },
): Promise<{ brightest: Rgb; darkest: Rgb }> {
  const png = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    const lum = (i: number) => 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    let hi = 0;
    let lo = 0;
    for (let i = 4; i < data.length; i += 4) {
      if (lum(i) > lum(hi)) hi = i;
      if (lum(i) < lum(lo)) lo = i;
    }
    return {
      brightest: [data[hi], data[hi + 1], data[hi + 2]] as [number, number, number],
      darkest: [data[lo], data[lo + 1], data[lo + 2]] as [number, number, number],
    };
  }, png);
}
