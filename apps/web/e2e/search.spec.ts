import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { bottomBar, pageCount } from "./footer";
import { ANY_COUNT } from "./fixture-facts";
import { searchCalls } from "./reader-hook";

const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);
const shot = (name: string) => path.resolve(__dirname, "__screenshots__", name);
const sidebar = (page: Page) => page.getByTestId("sidebar");
const field = (page: Page) => sidebar(page).getByRole("searchbox", { name: "Search in book" });
const groups = (page: Page) => page.getByTestId("search-group");
const cards = (page: Page) => page.getByTestId("search-card");

/** Imports Pride and Prejudice, opens it and opens the sidebar's search. */
async function openSearch(page: Page) {
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await expect(pageCount(page)).toHaveText(ANY_COUNT, { timeout: 15_000 });
  await sidebar(page).getByRole("button", { name: "Search", exact: true }).click();
  await expect(field(page)).toBeFocused();
}

async function openOptions(page: Page) {
  await sidebar(page).getByRole("button", { name: "Search options" }).click();
}

/** True when `word` is visible on screen in some book frame (not just in the loaded section's text). */
async function wordOnScreen(page: Page, word: string): Promise<boolean> {
  for (const frame of page.frames()) {
    if (frame === page.mainFrame()) continue;
    const found = await frame
      .evaluate((w) => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const at = (n.textContent ?? "").indexOf(w);
          if (at === -1) continue;
          const range = document.createRange();
          range.setStart(n, at);
          range.setEnd(n, at + w.length);
          const onScreen = Array.from(range.getClientRects()).some(
            (r) => r.width > 0 && r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight,
          );
          if (onScreen) return true;
        }
        return false;
      }, word)
      .catch(() => false);
    if (found) return true;
  }
  return false;
}

test("typing a word shows grouped results with the match in bold", async ({ page }) => {
  await openSearch(page);
  await field(page).fill("Netherfield");
  await expect(groups(page).first()).toBeVisible({ timeout: 15_000 });
  const first = cards(page).first();
  await expect(first.getByTestId("search-match")).toHaveText("Netherfield");
  await expect(first.getByTestId("search-match")).toHaveCSS("font-weight", "700");
  await expect(sidebar(page).getByTestId("chapter-list")).toHaveCount(0);
  // Group headers use the chapter list's labels, with a right-aligned count.
  await expect(groups(page).first().getByTestId("search-count")).toHaveText(/^\d+$/);
  await expect(page.getByText("Searching…")).toHaveCount(0, { timeout: 30_000 });
  await page.screenshot({ path: shot("search.png") });
});

test("results in dark use the dark red", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openSearch(page);
  await field(page).fill("Netherfield");
  await expect(cards(page).first()).toBeVisible({ timeout: 15_000 });
  await expect(cards(page).first().getByTestId("search-match")).toHaveCSS("color", "rgb(229, 83, 75)");
  await expect(page.getByText("Searching…")).toHaveCount(0, { timeout: 30_000 });
  await page.screenshot({ path: shot("search-dark.png") });
});

test("light results use the light red", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openSearch(page);
  await field(page).fill("Netherfield");
  await expect(cards(page).first().getByTestId("search-match")).toHaveCSS("color", "rgb(201, 60, 55)", { timeout: 15_000 });
});

test("clicking a card jumps to the match and shades the card", async ({ page }) => {
  await openSearch(page);
  await field(page).fill("Netherfield");
  const first = cards(page).first();
  await expect(first).toBeVisible({ timeout: 15_000 });
  const before = await bottomBar(page).textContent();
  await first.click();
  await expect(bottomBar(page)).not.toHaveText(before ?? "");
  await expect.poll(() => wordOnScreen(page, "Netherfield"), { timeout: 10_000 }).toBe(true);
  await expect(first).toHaveAttribute("data-selected", "true");
  // Pinned sidebar: still open, results still shown.
  await expect(sidebar(page)).toBeVisible();
  await expect(first).toBeVisible();
});

test("Match case: lowercase 'netherfield' has no matches, case-insensitive finds them", async ({ page }) => {
  await openSearch(page);
  await openOptions(page);
  await sidebar(page).getByLabel("Match case").check();
  await field(page).fill("netherfield");
  await expect(sidebar(page).getByText("No matches")).toBeVisible({ timeout: 30_000 });
  await sidebar(page).getByLabel("Match case").uncheck();
  await expect(cards(page).first()).toBeVisible({ timeout: 15_000 });
  await expect(sidebar(page).getByText("No matches")).toHaveCount(0);
});

/** Waits for the first card, then for the search to finish streaming. */
async function settled(page: Page) {
  await expect(cards(page).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Searching…")).toHaveCount(0, { timeout: 60_000 });
}

test("Whole words: 'the' never matches inside a longer word, and finds fewer than without", async ({ page }) => {
  await openSearch(page);
  await field(page).fill("the");
  await settled(page);
  const looseCount = await cards(page).count();

  await openOptions(page);
  await sidebar(page).getByLabel("Whole words").check();
  // The old results disappear while the new search starts; wait for the new ones.
  await settled(page);
  const strictCount = await cards(page).count();
  expect(strictCount).toBeGreaterThan(5);
  expect(strictCount).toBeLessThan(looseCount);

  // The letters around each match (excerpts end/start with an ellipsis or a space) are not letters.
  const letter = /\p{L}/u;
  const befores = await page.getByTestId("search-before").allTextContents();
  const afters = await page.getByTestId("search-after").allTextContents();
  expect(befores).toHaveLength(strictCount);
  for (const b of befores) expect(b.slice(-1)).not.toMatch(letter);
  for (const a of afters) expect(a.slice(0, 1)).not.toMatch(letter);
});

test("results are grouped under the chapter the match is in", async ({ page }) => {
  await openSearch(page);
  await field(page).fill("Netherfield");
  await settled(page);
  const labels = (await groups(page).locator("button[aria-expanded]").allTextContents()).map((t) => t.replace(/\d+$/, "").trim());
  // The first Netherfield is in chapter I, not under the title block that shares its file.
  expect(labels[0]).toBe("Chapter I.");
  expect(labels).not.toContain("PRIDE. and PREJUDICE");
  expect(labels.some((l) => /CHAPTER III\.$/.test(l))).toBe(true);
  // One heading per chapter: no label repeats.
  expect(new Set(labels).size).toBe(labels.length);
});

test("the clear button returns to the chapter list", async ({ page }) => {
  await openSearch(page);
  await field(page).fill("Netherfield");
  await expect(cards(page).first()).toBeVisible({ timeout: 15_000 });
  await sidebar(page).getByRole("button", { name: "Clear search" }).click();
  await expect(field(page)).toHaveValue("");
  await expect(cards(page)).toHaveCount(0);
  // Closing search (the icon) shows the chapter list again.
  await sidebar(page).getByRole("button", { name: "Search", exact: true }).click();
  await expect(sidebar(page).getByTestId("chapter-list")).toBeVisible();
  await expect(field(page)).toHaveCount(0);
});

test("closing search while results are showing returns to the chapter list", async ({ page }) => {
  await openSearch(page);
  await field(page).fill("Netherfield");
  await expect(cards(page).first()).toBeVisible({ timeout: 15_000 });
  await sidebar(page).getByRole("button", { name: "Search", exact: true }).click();
  await expect(sidebar(page).getByTestId("chapter-list")).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
});

test("typing quickly runs only the final query", async ({ page }) => {
  await openSearch(page);
  expect(await searchCalls(page)).toBe(0);
  await field(page).pressSequentially("Netherfield", { delay: 40 });
  await expect(cards(page).first()).toBeVisible({ timeout: 15_000 });
  expect(await searchCalls(page)).toBe(1);
  await expect(cards(page).first().getByTestId("search-match")).toHaveText("Netherfield");
});

test("a newer query replaces the older results (no stale groups)", async ({ page }) => {
  await openSearch(page);
  await field(page).fill("the");
  await expect(cards(page).first()).toBeVisible({ timeout: 15_000 });
  await field(page).fill("Bingley");
  await expect(cards(page).first().getByTestId("search-match")).toHaveText(/bingley/i, { timeout: 15_000 });
  await expect(page.getByText("Searching…")).toHaveCount(0, { timeout: 30_000 });
  const matches = await page.getByTestId("search-match").allTextContents();
  expect(matches.length).toBeGreaterThan(0);
  for (const m of matches) expect(m.toLowerCase()).toBe("bingley");
});

test("a query with no hits shows No matches", async ({ page }) => {
  await openSearch(page);
  await field(page).fill("zzzxqjk");
  await expect(sidebar(page).getByText("No matches")).toBeVisible({ timeout: 30_000 });
});
