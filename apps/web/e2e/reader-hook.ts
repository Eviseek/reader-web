import type { Page } from "@playwright/test";
// Type-only import: brings in the single `window.__readerTest` declaration.
import type { HighlightOverlayEntry } from "../src/lib/reader/test-hook";

/** Waits for the reader's dev/test hook, then navigates with it. */
export async function readerGoTo(page: Page, target: { charOffset: number } | { cfi: string }): Promise<void> {
  await page.waitForFunction(() => !!window.__readerTest);
  await page.evaluate((t) => window.__readerTest!.goTo(t), target);
}

/** The highlights drawn in the loaded section ([] before the reader is up). */
export function highlightOverlay(page: Page): Promise<HighlightOverlayEntry[]> {
  return page.evaluate(() => window.__readerTest?.highlightOverlay() ?? []);
}

/** How many times Reader.search() has been called so far. */
export function searchCalls(page: Page): Promise<number> {
  return page.evaluate(() => window.__readerTest?.searchCalls() ?? 0);
}
