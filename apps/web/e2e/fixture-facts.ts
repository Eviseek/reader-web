import { PAGE_SIZE } from "@reader/shared";

// Facts about e2e/fixtures/pride-and-prejudice.epub. Specs import these instead of literals, so a
// page-size change touches this file only.
export const FIXTURE_TOTAL_CHARS = 733_276;
/** Absolute char offset of "truth universally acknowledged", right after the "Chapter I." heading. */
export const TRUTH_OFFSET = 29_959;
export const TOTAL_PAGES = Math.ceil(FIXTURE_TOTAL_CHARS / PAGE_SIZE);
/** The 1-based virtual page that holds TRUTH_OFFSET. */
export const TRUTH_PAGE = Math.floor(TRUTH_OFFSET / PAGE_SIZE) + 1;
/** Matches any bottom-bar count of this book, e.g. "8/367". */
export const ANY_COUNT = new RegExp(`^\\d+/${TOTAL_PAGES}$`);
