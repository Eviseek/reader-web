import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { readerGoTo } from "./reader-hook";

// Offset 29959 is virtual page 20 ("Chapter I." page; fixture facts). It is only 41 chars before
// page 21, which makes it a good page for checking that a jump lands on the bookmarked page.
const OFFSET = 29959;
const PAGE = "p. 20";
const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);
const shot = (name: string) => path.resolve(__dirname, "__screenshots__", name);
const footer = (page: Page) => page.getByTestId("reader-footer");
const sidebar = (page: Page) => page.getByTestId("sidebar");
const entries = (page: Page) => page.getByTestId("bookmark-entry");
const toggle = (page: Page) => page.getByTestId("bookmark-toggle");

async function openBook(page: Page) {
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await expect(footer(page)).toContainText("of 489", { timeout: 15_000 });
  await readerGoTo(page, { charOffset: OFFSET });
  await expect(footer(page)).toContainText(`${PAGE} of 489`, { timeout: 15_000 });
}

const openTab = (page: Page) => sidebar(page).getByRole("tab", { name: "Bookmarks" }).click();

async function tabsSettled(page: Page) {
  await expect(sidebar(page).getByRole("tab", { name: "Chapters" })).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
}

/** Bookmark rows saved in IndexedDB (database "reader"), live ones only. */
const savedBookmarks = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ id: string; charOffset: number }[]>((resolve, reject) => {
        const open = indexedDB.open("reader");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction("bookmarks").objectStore("bookmarks").getAll();
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            db.close();
            resolve((req.result as { id: string; charOffset: number; deletedAt?: string }[]).filter((b) => !b.deletedAt));
          };
        };
      }),
  );

// Both layouts: 1100 px is one page next to the sidebar (the reading area is under 900 px),
// 1800 px gives two pages.
for (const [layout, width] of [
  ["1 page", 1100],
  ["2 pages", 1800],
] as const) {
  test(`${layout}: a bookmark's entry jumps back to the bookmarked page, even right after page turns`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await openBook(page);
    await openTab(page);
    await expect(sidebar(page)).toContainText("No bookmarks yet");
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");

    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
    await expect(entries(page)).toHaveCount(1);
    await expect(entries(page).first()).toContainText(PAGE);
    // In two pages the footer follows the first visible char, which can be the title heading
    // just before "Chapter I." (CLAUDE.md, Gotchas), so either label is right there.
    await expect(entries(page).first()).toContainText(layout === "1 page" ? "Chapter I." : /Chapter I\.|PRIDE\. and PREJUDICE/);
    await expect(entries(page).first().locator("span.font-serif")).not.toBeEmpty();

    // Turn pages (crossing into the next section), then click the entry at once, without
    // waiting for the page-turn animation: the jump must not be lost.
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
    await entries(page).first().getByRole("button").first().click();
    await expect(footer(page)).toContainText(`${PAGE} of 489`);
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  });
}

for (const [layout, width] of [
  ["1 page", 1100],
  ["2 pages", 1800],
] as const) {
  // A page reached with the arrow keys can start a few chars off the one reached with goTo, so
  // the round trip is checked on this path too. With two pages an arrow may skip p. 20: the page
  // the arrows land on (first one at or after p. 20) is the one that must round-trip.
  test(`${layout}: a bookmark on a page reached with the arrow keys round-trips`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await openBook(page);
    await readerGoTo(page, { charOffset: 25000 });
    await expect(footer(page)).toContainText(/p\. (1[0-9]) of 489/, { timeout: 15_000 });
    await page.waitForTimeout(700);
    const pageNo = async () => Number(/p\. (\d+) of/.exec((await footer(page).textContent()) ?? "")?.[1] ?? 0);
    for (let i = 0; i < 20 && (await pageNo()) < 20; i++) {
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(700); // let the page turn finish, so the footer is settled
    }
    expect(await pageNo()).toBeGreaterThanOrEqual(20);
    const landed = (await footer(page).textContent())!.match(/p\. \d+ of 489/)![0];
    test.info().annotations.push({ type: "arrow-reached page", description: landed });

    await openTab(page);
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
    await expect(entries(page)).toHaveCount(1);
    await expect(entries(page).first()).toContainText(landed.replace(" of 489", ""));

    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
    await entries(page).first().getByRole("button").first().click();
    await expect(footer(page)).toContainText(landed);
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  });
}

test("a bookmark survives a reload, and x removes it", async ({ page }) => {
  await openBook(page);
  await openTab(page);
  await toggle(page).click();
  await expect(entries(page)).toHaveCount(1);

  await page.waitForTimeout(800); // the position is saved 500 ms after the last page turn
  await page.reload();
  await expect(footer(page)).toContainText("of 489", { timeout: 15_000 });
  await openTab(page);
  await expect(entries(page)).toHaveCount(1);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  await tabsSettled(page);
  await page.screenshot({ path: shot("bookmarks-tab.png") });

  await page.getByRole("button", { name: `Remove bookmark: ${PAGE}` }).click();
  await expect(entries(page)).toHaveCount(0);
  await expect(sidebar(page)).toContainText("No bookmarks yet");
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  expect(await savedBookmarks(page)).toEqual([]);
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

test("a failed save shows a toast, and the next toggle still works", async ({ page }) => {
  await openBook(page);
  await openTab(page);
  // Fail the next id generation once (as when crypto.randomUUID is missing outside a secure context).
  await page.evaluate(() => {
    const original = crypto.randomUUID.bind(crypto);
    let failed = false;
    crypto.randomUUID = (() => {
      if (failed) return original();
      failed = true;
      throw new TypeError("crypto.randomUUID is not a function");
    }) as typeof crypto.randomUUID;
  });
  await toggle(page).click();
  await expect(page.getByText("Couldn't save the bookmark.", { exact: true })).toBeVisible();
  await expect(entries(page)).toHaveCount(0);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  expect(await savedBookmarks(page)).toEqual([]);

  await toggle(page).click();
  await expect(entries(page)).toHaveCount(1);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  expect(await savedBookmarks(page)).toHaveLength(1);
});

test("rapid toggles are applied in order and never create duplicates", async ({ page }) => {
  await openBook(page);
  await openTab(page);
  // Three clicks in one task, before React can re-render: add, remove, add.
  await toggle(page).evaluate((el: HTMLButtonElement) => {
    el.click();
    el.click();
    el.click();
  });
  await expect(entries(page)).toHaveCount(1);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await savedBookmarks(page)).length).toBe(1);

  // Two more: remove then add, so still exactly one.
  await toggle(page).evaluate((el: HTMLButtonElement) => {
    el.click();
    el.click();
  });
  await expect(entries(page)).toHaveCount(1);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  expect(await savedBookmarks(page)).toHaveLength(1);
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
