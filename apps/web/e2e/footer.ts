import type { Page } from "@playwright/test";

// The reader's bottom bar: "{page}/{total}", the chapter, the page slider and ‹ ›.

export const bottomBar = (page: Page) => page.getByTestId("bottom-bar");
/**
 * Exactly "{page}/{total}", e.g. "8/367". On a phone viewport (below 768 px) the bars have no
 * count (owner decision 1, #20), so it is the hidden-bars corner count, `ambient-page`: the same
 * text, present (faded out) while the bars show. Read when called, so it follows a resize.
 */
export const pageCount = (page: Page) =>
  page.getByTestId((page.viewportSize()?.width ?? Infinity) < 768 ? "ambient-page" : "page-count");
export const chapterLabel = (page: Page) => page.getByTestId("chapter-label");

/** The current virtual page number shown in the bottom bar. */
export async function currentPage(page: Page): Promise<number> {
  const text = (await pageCount(page).textContent()) ?? "";
  const m = /^(\d+)\/(\d+)$/.exec(text);
  if (!m) throw new Error(`Unexpected page count: ${JSON.stringify(text)}`);
  return Number(m[1]);
}
