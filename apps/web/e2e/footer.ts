import type { Page } from "@playwright/test";

// The reader's bottom bar: "{page}/{total}", the chapter, the page slider and ‹ ›.

export const bottomBar = (page: Page) => page.getByTestId("bottom-bar");
/** Exactly "{page}/{total}", e.g. "8/367". */
export const pageCount = (page: Page) => page.getByTestId("page-count");
export const chapterLabel = (page: Page) => page.getByTestId("chapter-label");

/** The current virtual page number shown in the bottom bar. */
export async function currentPage(page: Page): Promise<number> {
  const text = (await pageCount(page).textContent()) ?? "";
  const m = /^(\d+)\/(\d+)$/.exec(text);
  if (!m) throw new Error(`Unexpected page count: ${JSON.stringify(text)}`);
  return Number(m[1]);
}
