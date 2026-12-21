import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { currentPage, pageCount } from "./footer";
import { ANY_COUNT, TOTAL_PAGES, TRUTH_OFFSET, TRUTH_PAGE } from "./fixture-facts";
import { readerGoTo } from "./reader-hook";

// Offset 29959 is virtual page 15 ("Chapter I." page; fixture facts). It is only 41 chars before
// page 16 (30000 = 15 x 2000), which makes it a good page for checking that a jump lands on the bookmarked page.
const OFFSET = TRUTH_OFFSET;
const PAGE = `p. ${TRUTH_PAGE}`;
const COUNT = `${TRUTH_PAGE}/${TOTAL_PAGES}`;
const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);
const shot = (name: string) => path.resolve(__dirname, "__screenshots__", name);
const sidebar = (page: Page) => page.getByTestId("sidebar");
const entries = (page: Page) => page.getByTestId("bookmark-entry");
const toggle = (page: Page) => page.getByTestId("bookmark-toggle");

async function openBook(page: Page) {
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await expect(pageCount(page)).toHaveText(ANY_COUNT, { timeout: 15_000 });
  await readerGoTo(page, { charOffset: OFFSET });
  await expect(pageCount(page)).toHaveText(COUNT, { timeout: 15_000 });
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
    // just before "Chapter I." (CLAUDE.md, Gotchas), so either heading is right there.
    await expect(page.getByTestId("bookmark-group").first().locator("h3")).toHaveText(
      layout === "1 page" ? "Chapter I." : /Chapter I\.|PRIDE\. and PREJUDICE/,
    );
    await expect(entries(page).first().locator("span.font-serif")).not.toBeEmpty();

    // Turn pages (crossing into the next section), then click the entry at once, without
    // waiting for the page-turn animation: the jump must not be lost.
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
    await entries(page).first().getByRole("button").first().click();
    await expect(pageCount(page)).toHaveText(COUNT);
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  });
}

for (const [layout, width] of [
  ["1 page", 1100],
  ["2 pages", 1800],
] as const) {
  // A page reached with the arrow keys can start a few chars off the one reached with goTo, so
  // the round trip is checked on this path too. With two pages an arrow may skip the bookmarked page: the page
  // the arrows land on (first one at or after it) is the one that must round-trip.
  test(`${layout}: a bookmark on a page reached with the arrow keys round-trips`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await openBook(page);
    await readerGoTo(page, { charOffset: 25000 });
    await expect(pageCount(page)).toHaveText(new RegExp(`^1\\d/${TOTAL_PAGES}$`), { timeout: 15_000 });
    await page.waitForTimeout(700);
        for (let i = 0; i < 20 && (await currentPage(page)) < TRUTH_PAGE; i++) {
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(700); // let the page turn finish, so the footer is settled
    }
    const landed = await currentPage(page);
    expect(landed).toBeGreaterThanOrEqual(TRUTH_PAGE);
    test.info().annotations.push({ type: "arrow-reached page", description: `${landed}/${TOTAL_PAGES}` });

    await openTab(page);
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
    await expect(entries(page)).toHaveCount(1);
    await expect(entries(page).first()).toContainText(`p. ${landed}`);

    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
    await entries(page).first().getByRole("button").first().click();
    await expect(pageCount(page)).toHaveText(`${landed}/${TOTAL_PAGES}`);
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
  await expect(pageCount(page)).toHaveText(ANY_COUNT, { timeout: 15_000 });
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

test("marker shows on a bookmarked page and removes it", async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 720 });
  await openBook(page);
  const marker = page.getByTestId("page-bookmark-marker");
  await expect(marker).toHaveCount(0);

  await toggle(page).click();
  await expect(marker).toBeVisible();
  const area = (await page.getByTestId("book-area").boundingBox())!;
  const box = (await marker.boundingBox())!;
  const topBar = (await page.locator("header").first().boundingBox())!;
  expect(box.x).toBeGreaterThan(area.x + area.width / 2);
  expect(box.x + box.width).toBeLessThanOrEqual(area.x + area.width);
  expect(box.y).toBeGreaterThanOrEqual(topBar.y + topBar.height);
  expect(box.y + box.height).toBeLessThan(area.y + area.height / 2);

  await marker.click();
  await expect(marker).toHaveCount(0);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  await openTab(page);
  await expect(entries(page)).toHaveCount(0);
  await expect(sidebar(page)).toContainText("No bookmarks yet");
});

test("marker is 48 px", async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 720 });
  await openBook(page);
  await toggle(page).click();
  const icon = page.getByTestId("page-bookmark-marker").locator("svg");
  await expect(icon).toBeVisible();
  const box = (await icon.boundingBox())!;
  expect(Math.abs(box.width - 48)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.height - 48)).toBeLessThanOrEqual(1);
});

/**
 * Which characters of the shown page does the rect (page coordinates) cover? Measured in the book
 * iframe with a Range per character, so it is real layout, not an estimate.
 */
async function coveredChars(page: Page, r: { x: number; y: number; width: number; height: number }) {
  return page.evaluate((r) => {
    const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
    const doc = view!.renderer!.getContents()[0].doc;
    const f = doc.defaultView!.frameElement!.getBoundingClientRect();
    const hits: { top: number; width: number; ch: string }[] = [];
    // Only glyphs that are really on screen. A 1-page layout keeps the neighbouring columns in the
    // same document, and the paginator hides them by clipping: so intersect the rects of every
    // clipping ancestor of the frame (iframe, its wrapper, #container, #top).
    let clip = { l: -Infinity, t: -Infinity, r: Infinity, b: Infinity };
    for (let e: Element | null = doc.defaultView!.frameElement; e; e = e.parentElement) {
      if (getComputedStyle(e).overflowX === "visible") continue;
      const b = e.getBoundingClientRect();
      clip = { l: Math.max(clip.l, b.left), t: Math.max(clip.t, b.top), r: Math.min(clip.r, b.right), b: Math.min(clip.b, b.bottom) };
    }
    const inFrame = (q: DOMRect) => f.x + q.left >= clip.l - 1 && f.x + q.right <= clip.r + 1 && f.y + q.top >= clip.t - 1 && f.y + q.bottom <= clip.b + 1;
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const range = doc.createRange();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n as Text;
      range.selectNodeContents(t);
      const near = [...range.getClientRects()].some(
        (q) => f.x + q.right > r.x && f.x + q.left < r.x + r.width && f.y + q.bottom > r.y && f.y + q.top < r.y + r.height,
      );
      if (!near) continue;
      for (let i = 0; i < t.data.length; i++) {
        range.setStart(t, i);
        range.setEnd(t, i + 1);
        for (const q of range.getClientRects()) {
          const w = Math.min(f.x + q.right, r.x + r.width) - Math.max(f.x + q.left, r.x);
          const h = Math.min(f.y + q.bottom, r.y + r.height) - Math.max(f.y + q.top, r.y);
          if (w > 0 && h > 0 && inFrame(q) && t.data[i].trim()) hits.push({ top: Math.round(q.top), width: Math.round(w), ch: t.data[i] });
        }
      }
    }
    return hits;
  }, r);
}

// Review Focus 3: with no top band the first text line starts right under the top bar. In a book
// area under 65rem (1040 px) the marker sits in the right page margin (about 27 px at 390 px) and
// must cover no text at all.
// Mid-chapter page, where text starts at the very top of the text area.
test("narrow window: the marker sits in the margin, covers no text and stays clickable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openBook(page);
  await readerGoTo(page, { charOffset: 100000 });
  await expect(pageCount(page)).not.toHaveText(COUNT);
  await page.waitForTimeout(700);
  await toggle(page).click();
  const marker = page.getByTestId("page-bookmark-marker");
  await expect(marker).toBeVisible();
  const box = (await marker.locator("svg").boundingBox())!;
  const hits = await coveredChars(page, box);
    await page.screenshot({ path: shot("ui-14-marker-narrow.png") });
  expect(hits, "characters under the marker").toEqual([]);
  expect(box.x + box.width).toBeLessThanOrEqual(390);

  await marker.click();
  await expect(marker).toHaveCount(0);
});

// The marker is sized by the book area, not the viewport: at 768x1024 the pinned sidebar leaves
// 488 px, so the 48 px marker would cover text there.
test("768x1024 with the sidebar pinned: the marker covers no text", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openBook(page);
  await expect(sidebar(page)).toBeVisible();
  await readerGoTo(page, { charOffset: 100000 });
  await expect(pageCount(page)).not.toHaveText(COUNT);
  await page.waitForTimeout(700);
  await toggle(page).click();
  const marker = page.getByTestId("page-bookmark-marker");
  await expect(marker).toBeVisible();
  const area = (await page.getByTestId("book-area").boundingBox())!;
  expect(area.width, "book area beside the pinned sidebar").toBeLessThan(1040);
  const box = (await marker.locator("svg").boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(25);
  const hits = await coveredChars(page, box);
  await page.screenshot({ path: shot("ui-14-marker-768-pinned.png") });
  expect(hits, "characters under the marker").toEqual([]);
});

for (const theme of ["light", "dark"] as const) {
  test(`${theme} theme: marker on the right page's corner (screenshot)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.setViewportSize({ width: 1800, height: 720 });
    await openBook(page);
    await toggle(page).click();
    await expect(page.getByTestId("page-bookmark-marker")).toBeVisible();
    await page.screenshot({ path: shot(`ui-05-marker-${theme}.png`) });
  });
}

/** Two bookmarks, in "Chapter I." and chapter 3, with the Bookmarks tab open. */
async function bookmarkTwoChapters(page: Page) {
  await page.setViewportSize({ width: 1100, height: 720 });
  await openBook(page);
  await openTab(page);
  await toggle(page).click(); // "Chapter I."
  await expect(entries(page)).toHaveCount(1);

  // Chapter 3's TOC entry is further on; jump into it and bookmark that page too.
  await page.getByRole("tab", { name: "Chapters" }).click();
  await page.getByRole("button", { name: /CHAPTER III\./ }).click();
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  await toggle(page).click();
  await openTab(page);
  await expect(entries(page)).toHaveCount(2);
}

test("grouped by chapter", async ({ page }) => {
  await bookmarkTwoChapters(page);

  const groups = page.getByTestId("bookmark-group");
  await expect(groups).toHaveCount(2);
  await expect(groups.locator("h3")).toHaveText(["Chapter I.", "He rode a black horse. CHAPTER III."]);
  await expect(groups.nth(0).getByTestId("bookmark-entry")).toHaveCount(1);
  await expect(groups.nth(1).getByTestId("bookmark-entry")).toHaveCount(1);

  // Only the second group has a divider above it; the heading colour is not the snippet colour.
  await expect(groups.nth(0)).toHaveCSS("border-top-width", "0px");
  await expect(groups.nth(1)).toHaveCSS("border-top-width", "1px");
  const headingColour = await groups.nth(0).locator("h3").evaluate((el) => getComputedStyle(el).color);
  const snippetColour = await groups.nth(0).locator("span.font-serif").evaluate((el) => getComputedStyle(el).color);
  expect(headingColour).not.toBe(snippetColour);
  await expect(groups.nth(0).locator("h3")).toHaveCSS("color", "rgb(154, 52, 18)"); // #9a3412
  await tabsSettled(page);
  await page.screenshot({ path: shot("ui-06-bookmark-groups.png") });
});

test("dark theme: grouped by chapter", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await bookmarkTwoChapters(page);
  const groups = page.getByTestId("bookmark-group");
  await expect(groups).toHaveCount(2);
  await expect(groups.nth(0).locator("h3")).toHaveCSS("color", "rgb(253, 186, 116)"); // #fdba74
  await expect(groups.nth(1)).toHaveCSS("border-top-width", "1px");
  await tabsSettled(page);
  await page.screenshot({ path: shot("ui-16-bookmark-groups-dark.png") });
});
