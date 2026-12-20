import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { select } from "./book-select";
import { bottomBar, currentPage, pageCount } from "./footer";
import { ANY_COUNT, TOTAL_PAGES, TRUTH_PAGE } from "./fixture-facts";
import { extremes } from "./pixels";

// One browser context, one story: the whole of Phase 1, as a user would use it. It uses only the
// UI and the test hook only optionally, so it also runs against `next build && next start` (E2E_PROD=1).
// Fixture facts (e2e/fixture-facts.ts): "Chapter I." opens on virtual page 15 of 367.
const PHRASE = "truth universally acknowledged";
const MERGED = "truth universally acknowledged, that a single";

const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);
const shot = (name: string) => path.resolve(__dirname, "__screenshots__", `walkthrough-${name}.png`);
const sidebar = (page: Page) => page.getByTestId("sidebar");
const tab = (page: Page, name: string) => sidebar(page).getByRole("tab", { name });

/** All rows of an IndexedDB store of database "reader". */
const rows = <T>(page: Page, store: string) =>
  page.evaluate(
    (s) =>
      new Promise<T[]>((resolve, reject) => {
        const open = indexedDB.open("reader");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction(s).objectStore(s).getAll();
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            db.close();
            resolve(req.result as T[]);
          };
        };
      }),
    store,
  );
const live = <T extends { deletedAt?: string }>(all: T[]) => all.filter((r) => !r.deletedAt);

/** Waits out the tab bar's color transition, so screenshots show the final state. */
const tabsSettled = (page: Page) => expect(tab(page, "Chapters")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

async function choose(page: Page, name: string) {
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("menuitemradio", { name, exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden(); // fully closed, so screenshots don't catch it fading
}

async function setSelectMode(page: Page, mode: "Instant Copy" | "Instant Highlight") {
  await page.getByRole("button", { name: mode }).click();
  await expect(page.getByRole("button", { name: mode })).toHaveAttribute("aria-pressed", "true");
}

/** The saved bookmark's offset and the book's TOC (offsets only; the label comes from the entry). */
const savedBookmark = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ charOffset: number; toc: { label: string; charOffset: number }[] }>((resolve, reject) => {
        const open = indexedDB.open("reader");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(["bookmarks", "books"]);
          const bms = tx.objectStore("bookmarks").getAll();
          const books = tx.objectStore("books").getAll();
          tx.oncomplete = () => {
            db.close();
            resolve({ charOffset: bms.result[0].charOffset, toc: books.result[0].pageMap.toc });
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );

async function goToChapterI(page: Page) {
  await tab(page, "Chapters").click();
  await sidebar(page).getByTestId("toc-entry").filter({ hasText: /^\s*Chapter I\./ }).first().click();
  await expect(pageCount(page)).toHaveText(`${TRUTH_PAGE}/${TOTAL_PAGES}`, { timeout: 15_000 });
}

/** ArrowRight until the footer changes: foliate drops a key press while a page turn is still in flight. */
async function turnPage(page: Page) {
  const before = (await bottomBar(page).textContent()) ?? "";
  await expect(async () => {
    await page.keyboard.press("ArrowRight");
    await expect(bottomBar(page)).not.toHaveText(before, { timeout: 1_500 });
  }).toPass({ timeout: 15_000 });
}

/** Presses `key` until the page count grows: foliate drops a key press while a page turn is in flight. */
async function pressUntilNext(page: Page, key: string) {
  const from = await currentPage(page);
  await expect(async () => {
    await page.keyboard.press(key);
    expect(await currentPage(page)).toBeGreaterThan(from);
  }).toPass({ intervals: [250], timeout: 15_000 });
}

/**
 * The on-screen box of `text` in the book. The book iframe is inside foliate's closed shadow DOM,
 * so go through the page's frames and measure the text there, then add the iframe's own offset.
 */
async function textBox(page: Page, text: string) {
  for (const frame of page.frames().filter((f) => f !== page.mainFrame())) {
    const rect = await frame
      .evaluate((t) => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const i = (n.textContent ?? "").indexOf(t);
          if (i < 0) continue;
          const range = document.createRange();
          range.setStart(n, i);
          range.setEnd(n, i + t.length);
          const r = range.getClientRects()[0];
          return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
        }
        return null;
      }, text)
      .catch(() => null);
    if (!rect) continue;
    const at = (await (await frame.frameElement()).boundingBox())!;
    return { x: at.x + rect.x, y: at.y + rect.y, width: rect.width, height: rect.height };
  }
  throw new Error(`"${text}" is not on screen`);
}

/** Where the book iframe and the two bar zones are on screen (the zones are fixed, whether or not the bars show). */
const bandRects = (page: Page) =>
  page.evaluate(() => {
    const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
    const frame = view?.renderer?.getContents()[0]?.doc.defaultView?.frameElement;
    const rect = (el: Element | null | undefined) => {
      const r = el?.getBoundingClientRect();
      return r ? { top: r.top, bottom: r.bottom } : null;
    };
    return {
      frame: rect(frame),
      top: rect(document.querySelector('[data-testid="bar-zone-top"]')),
      bottom: rect(document.querySelector('[data-testid="bar-zone-bottom"]')),
    };
  });

test("Phase 1 walkthrough: import, read, style, annotate, search, reload", async ({ page, context }) => {
  test.setTimeout(120_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1800, height: 900 }); // wide enough for two pages next to the sidebar

  // 1. Import and open.
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await expect(page.getByTestId("book-card")).toHaveCount(1);
  await page.screenshot({ path: shot("1-library") });
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await expect(pageCount(page)).toHaveText(ANY_COUNT, { timeout: 15_000 });

  // 2. Two pages side by side, and arrow keys turn pages.
  await expect(page.getByRole("button", { name: "2 pages" })).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(() =>
      page.evaluate(
        () => (document.querySelector("foliate-view") as (Element & { renderer?: Element }) | null)?.renderer?.getAttribute("max-column-count") ?? null,
      ),
    )
    .toBe("2");
  await goToChapterI(page);
  await turnPage(page);
  await turnPage(page);
  await page.screenshot({ path: shot("2-two-pages") });

  // 2a. (#13) The page is taller: the book's frame runs from the top bar to the bottom bar, so the
  // text is cut off where the bars are (no margin band above or below).
  await expect(async () => {
    const r = await bandRects(page);
    expect(r.frame && r.top && r.bottom).toBeTruthy();
    expect(Math.abs(r.frame!.top - r.top!.bottom)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.bottom!.top - r.frame!.bottom)).toBeLessThanOrEqual(1);
  }).toPass({ timeout: 5_000 });

  // 2b. Space and ArrowDown turn pages too; the bottom bar's slider scrubs, and Go back undoes it.
  await pressUntilNext(page, "Space");
  await pressUntilNext(page, "ArrowDown");
  // The jump to Chapter I. offered its own Go back; two jumps in a row would return to the first
  // place (by design), so dismiss that one to test the scrub on its own.
  const goBack = page.getByRole("status").filter({ has: page.getByRole("button", { name: "Go back" }) });
  await goBack.getByRole("button", { name: "Dismiss" }).click();
  await expect(goBack).toBeHidden();
  const beforeScrub = await currentPage(page);
  const slider = page.getByTestId("page-slider");
  const box = (await slider.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height / 2);
  await expect.poll(() => currentPage(page), { timeout: 15_000 }).toBeGreaterThan(beforeScrub + 100);
  await expect(goBack).toBeVisible();
  await page.screenshot({ path: shot("2b-slider-go-back") });
  await goBack.getByRole("button", { name: "Go back" }).click();
  await expect.poll(async () => Math.abs((await currentPage(page)) - beforeScrub), { timeout: 15_000 }).toBeLessThanOrEqual(3);
  await expect(goBack).toBeHidden();

  // 3. Dark theme and Literata.
  await choose(page, "Dark");
  await choose(page, "Literata");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.screenshot({ path: shot("3-dark-literata") });

  // 4. Highlight, split, merge (spec 3.1). Back to Chapter I first, so the phrase is on screen.
  // (#17) The two mode buttons replace the old Select mode menu; Instant Highlight is the default.
  await expect(page.getByRole("button", { name: "Select mode" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Instant Highlight" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Instant Copy" })).toHaveAttribute("aria-pressed", "false");
  await goToChapterI(page);
  await tab(page, "Highlights").click();
  const texts = page.getByTestId("highlight-text");
  await select(page, PHRASE);
  await expect(texts).toHaveText([PHRASE]);
  await select(page, "universally", PHRASE); // inside a highlight: it splits in two
  await expect(texts).toHaveText(["truth", "acknowledged"]);
  await select(page, "acknowledged, that a single"); // partly on a highlight: merges
  await expect(texts).toHaveText(["truth", "acknowledged, that a single"]);
  await select(page, PHRASE); // spans two highlights: one merged highlight
  await expect(texts).toHaveText([MERGED]);
  // The text keeps its colour under the highlight: the brightest pixel in dark is the text colour.
  await page.mouse.move(0, 0);
  const { brightest } = await extremes(page, await textBox(page, PHRASE));
  [0xe8, 0xe6, 0xe3].forEach((v, i) => expect(Math.abs(brightest[i] - v)).toBeLessThanOrEqual(20));
  await tabsSettled(page);
  await page.screenshot({ path: shot("4-highlight-merged") });

  // 5. Copy mode: copies, shows "Copied", makes no highlight.
  await setSelectMode(page, "Instant Copy");
  await expect(page.getByRole("button", { name: "Instant Highlight" })).toHaveAttribute("aria-pressed", "false"); // one at a time
  await select(page, "single man in possession");
  await expect(page.getByText("Copied", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("single man in possession");
  await expect(texts).toHaveText([MERGED]);
  await page.screenshot({ path: shot("5-copied") });

  // 6. Bookmark this page.
  // The test hook is compiled out of a production build, so there `screen` is undefined and the
  // two checks that compare with it are skipped (the rest of the step still runs).
  const screen = await page.evaluate(() => window.__readerTest?.relocate());
  await page.getByTestId("bookmark-toggle").click();
  await expect(page.getByTestId("bookmark-toggle")).toHaveAttribute("aria-pressed", "true");
  await tab(page, "Bookmarks").click();
  await expect(page.getByTestId("bookmark-entry")).toHaveCount(1);
  await expect(page.getByTestId("page-bookmark-marker")).toBeVisible();
  await expect(page.getByTestId("bookmark-group")).toHaveCount(1);
  // (#14) At 1800 px wide the marker is 48 px (24 px below the sm breakpoint).
  const markerBox = (await page.getByTestId("page-bookmark-marker").locator("svg").boundingBox())!;
  expect(Math.abs(markerBox.width - 48)).toBeLessThanOrEqual(1);
  expect(Math.abs(markerBox.height - 48)).toBeLessThanOrEqual(1);
  // (#16) The chapter heading has its own colour (dark theme: #fdba74).
  await expect(page.getByTestId("bookmark-group").locator("h3")).toHaveCSS("color", "rgb(253, 186, 116)");
  // The bookmark is filed under the TOC entry that holds its first visible char. A jump to
  // "Chapter I." shows the screen that contains the heading, which can start a little before it (on
  // the title page), so the label depends on layout. Derive it, and check the offset is within one
  // screen before the heading.
  const saved = await savedBookmark(page);
  const entry = [...saved.toc].reverse().find((e) => e.charOffset <= saved.charOffset)!;
  await expect(page.getByTestId("bookmark-group").locator("h3")).toHaveText([entry.label]);
  const chapterI = saved.toc.find((e) => e.label === "Chapter I.")!;
  expect(chapterI.charOffset - saved.charOffset).toBeGreaterThanOrEqual(0);
  if (screen) {
    expect(saved.charOffset).toBe(screen.charOffset);
    expect(chapterI.charOffset - saved.charOffset).toBeLessThan(screen.endCharOffset - screen.charOffset);
  }
  await tabsSettled(page);
  await page.screenshot({ path: shot("6-bookmark") });

  // 7. Search and jump.
  await sidebar(page).getByRole("button", { name: "Search", exact: true }).click();
  await sidebar(page).getByRole("searchbox", { name: "Search in book" }).fill("Netherfield");
  // The first match is in Chapter I, on the page we are already on; take a later one.
  const card = page.getByTestId("search-card").nth(8);
  await expect(card).toBeVisible({ timeout: 15_000 });
  const beforeJump = (await bottomBar(page).textContent()) ?? "";
  await card.click();
  await expect(bottomBar(page)).not.toHaveText(beforeJump);
  await expect(card).toHaveAttribute("data-selected", "true");
  await page.screenshot({ path: shot("7-search-jump") });

  // 8. Wait until the position is saved, then reload and check that everything persisted.
  const where = (await bottomBar(page).textContent()) ?? "";
  await expect.poll(async () => (await rows<{ charOffset: number }>(page, "progress"))[0]?.charOffset ?? 0).toBeGreaterThan(30_000);
  const savedOffset = (await rows<{ charOffset: number }>(page, "progress"))[0].charOffset;
  await page.reload();
  await expect(pageCount(page)).toHaveText(ANY_COUNT, { timeout: 15_000 });

  // Settings: theme, font, select mode (also what is in localStorage).
  await expect(page.locator("html")).toHaveClass(/dark/);
  const settings = await page.evaluate(() => JSON.parse(localStorage.getItem("reader-settings-v1")!).state);
  expect(settings).toMatchObject({ theme: "dark", font: "literata", selectMode: "copy", pages: 2 });
  await expect(page.getByRole("button", { name: "Instant Copy" })).toHaveAttribute("aria-pressed", "true");
  // Progress: the same place as before the reload.
  await expect(bottomBar(page)).toHaveText(where);
  expect((await rows<{ charOffset: number }>(page, "progress"))[0].charOffset).toBeGreaterThan(savedOffset - 1600);
  // Highlight and bookmark.
  expect(live(await rows<{ text: string; deletedAt?: string }>(page, "highlights")).map((h) => h.text)).toEqual([MERGED]);
  await tab(page, "Highlights").click();
  await expect(page.getByTestId("highlight-text")).toHaveText([MERGED]);
  await tab(page, "Bookmarks").click();
  await expect(page.getByTestId("bookmark-entry")).toHaveCount(1);
  expect(live(await rows<{ deletedAt?: string }>(page, "bookmarks"))).toHaveLength(1);
  await tabsSettled(page);
  await page.screenshot({ path: shot("8-after-reload") });

  // 9. Unpin the sidebar (the "Pin sidebar" toggle, pressed → not pressed): after 3 s the bars
  // hide and only the chapter and page count stay.
  await sidebar(page).getByRole("button", { name: "Pin sidebar" }).click();
  await expect(sidebar(page).getByRole("button", { name: "Pin sidebar" })).toHaveAttribute("aria-pressed", "false");
  await page.mouse.move(900, 400);
  const shown = (testId: string) =>
    page.getByTestId(testId).evaluate((el) => {
      let o = 1;
      for (let n: Element | null = el; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
      return o;
    });
  await expect.poll(() => shown("bottom-bar"), { timeout: 10_000 }).toBe(0);
  await expect.poll(() => shown("top-bar")).toBe(0);
  await expect.poll(() => shown("ambient-chapter")).toBe(1);
  await expect.poll(() => shown("ambient-page")).toBe(1);
  await expect(page.getByTestId("ambient-page")).toHaveText(ANY_COUNT);
  await page.screenshot({ path: shot("9-bars-hidden") });

  // 9b. (#18) The bars slid out of their zones (up 48 px, down 48 px) instead of only fading.
  const zones = { top: (await page.getByTestId("bar-zone-top").boundingBox())!, bottom: (await page.getByTestId("bar-zone-bottom").boundingBox())! };
  for (const edge of ["top", "bottom"] as const) {
    const layer = (await page.getByTestId(`bar-layer-${edge}`).boundingBox())!;
    expect(layer.y - zones[edge].y, edge).toBe(edge === "top" ? -48 : 48);
  }
  // The overlay sidebar slides away: inert at once, unmounted after the 200 ms slide. (It is not a
  // transitionend wait: that never fires under reduced motion or in a hidden tab.)
  // Unpinned in step 9: the overlay sidebar auto-hid with the bars; moving into the top zone brings the chrome back.
  await page.mouse.move(900, 10);
  await expect.poll(() => shown("sidebar")).toBe(1);
  // One round trip: click, then read after a microtask. A separate read could land after the 200 ms slide.
  const inert = await page.evaluate(async () => {
    document.querySelector<HTMLButtonElement>('[data-testid=sidebar] button[aria-label="Hide sidebar"]')!.click();
    await Promise.resolve();
    return document.querySelector('[data-testid=sidebar]')?.hasAttribute("inert");
  });
  expect(inert, "inert at once, while it slides away").toBe(true);
  await expect(sidebar(page)).toHaveCount(0, { timeout: 1_000 });

  // 10. (#15) The count only ever rises by 0 or 1 over 20 turns. That needs screens that hold under
  // 2000 chars, so this step uses 390x844 with 140% text (as page-count.spec's strict test does).
  // At the walkthrough's own 1800x900 in two pages a screen holds far more, and the count can jump by more.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("reader-settings-v1")!);
    saved.state = { ...saved.state, pages: 1, textSize: 140, sidebarOpen: false };
    localStorage.setItem("reader-settings-v1", JSON.stringify(saved));
  });
  await page.reload();
  await expect(pageCount(page)).toHaveText(ANY_COUNT, { timeout: 15_000 });
  await page.mouse.move(195, 400);
  await page.waitForTimeout(700);
  const counts = [await currentPage(page)];
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(700); // foliate drops a press while a turn is in flight, so one turn at a time
    counts.push(await currentPage(page));
  }
  const steps = counts.slice(1).map((c, i) => c - counts[i]);
  expect(steps.filter((d) => d !== 0 && d !== 1), `count steps ${steps.join(",")}`).toEqual([]);
  expect(counts[20] - counts[0], "the walk really moved").toBeGreaterThanOrEqual(5);
  await page.screenshot({ path: shot("10-count-390") });
});
