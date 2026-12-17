import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// P&P's p. 3 is front matter, so use a page of real text (a non-empty snippet). Offset 32250 is
// virtual page 22, in chapter I and well away from a page edge (a jump back lands a few chars off).
const OFFSET = 32250;
const PAGE = "p. 22";
const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);
const shot = (name: string) => path.resolve(__dirname, "__screenshots__", name);
const footer = (page: Page) => page.getByTestId("reader-footer");
const sidebar = (page: Page) => page.getByTestId("sidebar");
const entries = (page: Page) => page.getByTestId("bookmark-entry");
const toggle = (page: Page) => page.getByTestId("bookmark-toggle");

type Hook = { __readerTest?: { goTo(target: { charOffset: number }): Promise<void> } };

async function openBook(page: Page) {
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await expect(footer(page)).toContainText("of 489", { timeout: 15_000 });
  await page.waitForFunction(() => !!(window as Hook).__readerTest);
  await page.evaluate((charOffset) => (window as Hook).__readerTest!.goTo({ charOffset }), OFFSET);
  await expect(footer(page)).toContainText(`${PAGE} of 489`, { timeout: 15_000 });
}

const openTab = (page: Page) => sidebar(page).getByRole("tab", { name: "Bookmarks" }).click();

async function tabsSettled(page: Page) {
  await expect(sidebar(page).getByRole("tab", { name: "Chapters" })).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
}

test("bookmark a page, jump back from a later page, remove it, and keep it across a reload", async ({ page }) => {
  await openBook(page);
  await openTab(page);
  await expect(sidebar(page)).toContainText("No bookmarks yet");
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");

  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  await expect(entries(page)).toHaveCount(1);
  await expect(entries(page).first()).toContainText(PAGE);
  await expect(entries(page).first()).toContainText("Chapter I.");
  await expect(entries(page).first().locator("span.font-serif")).not.toBeEmpty();

  // Later pages are not bookmarked; clicking the entry returns to the page.
  // One press at a time, letting each page-turn animation finish: a click during an animation
  // would be overridden by the animation's final position. (A screen is under one virtual page.)
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(700);
  }
  await expect(footer(page)).not.toContainText(`${PAGE} of`);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  await entries(page).first().getByRole("button").first().click();
  await expect(footer(page)).toContainText(`${PAGE} of 489`);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");

  // It survives a reload (which reopens at the last position, not at the bookmark).
  await page.evaluate(() => (window as Hook).__readerTest!.goTo({ charOffset: 32250 }));
  await expect(footer(page)).toContainText(`${PAGE} of 489`);
  await page.waitForTimeout(800); // the position is saved 500 ms after the last page turn
  await page.reload();
  await expect(footer(page)).toContainText("of 489", { timeout: 15_000 });
  await openTab(page);
  await expect(entries(page)).toHaveCount(1);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  await tabsSettled(page);
  await page.screenshot({ path: shot("bookmarks-tab.png") });

  // × removes it: empty list, outline icon.
  await page.getByRole("button", { name: `Remove bookmark: ${PAGE}` }).click();
  await expect(entries(page)).toHaveCount(0);
  await expect(sidebar(page)).toContainText("No bookmarks yet");
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
});

test("the toolbar button toggles the bookmark off again", async ({ page }) => {
  await openBook(page);
  await openTab(page);
  await toggle(page).click();
  await expect(entries(page)).toHaveCount(1);
  await toggle(page).click();
  await expect(entries(page)).toHaveCount(0);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
});

test("dark theme: bookmarks tab", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openBook(page);
  await openTab(page);
  await toggle(page).click();
  await expect(entries(page)).toHaveCount(1);
  await tabsSettled(page);
  await page.screenshot({ path: shot("bookmarks-tab-dark.png") });
});
