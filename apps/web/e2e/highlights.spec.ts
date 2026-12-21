import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { hasSelection, select } from "./book-select";
import { chapterLabel, pageCount } from "./footer";
import { ANY_COUNT, TOTAL_PAGES, TRUTH_OFFSET, TRUTH_PAGE } from "./fixture-facts";
import { extremes } from "./pixels";
import { highlightOverlay, readerGoTo } from "./reader-hook";

// Fixture facts: "truth universally acknowledged" is in section 1 at absolute offset 29959,
// on virtual page 15, right after the "Chapter I." heading (e2e/fixture-facts.ts).
const PHRASE = "truth universally acknowledged";
const PHRASE_OFFSET = TRUTH_OFFSET;
const META = `Chapter I. · p. ${TRUTH_PAGE}`;

const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);
const shot = (name: string) => path.resolve(__dirname, "__screenshots__", name);
const sidebar = (page: Page) => page.getByTestId("sidebar");
const cards = (page: Page) => page.getByTestId("highlight-card");
const cardTexts = (page: Page) => page.getByTestId("highlight-text");

/** Imports Pride and Prejudice into an empty library, opens it and shows the first sentence. */
async function openAtPhrase(page: Page) {
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await expect(pageCount(page)).toHaveText(ANY_COUNT, { timeout: 15_000 });
  await goToPhrase(page);
}

async function goToPhrase(page: Page) {
  await readerGoTo(page, { charOffset: PHRASE_OFFSET });
  await expect(pageCount(page)).toHaveText(`${TRUTH_PAGE}/${TOTAL_PAGES}`, { timeout: 15_000 });
}

const overlay = highlightOverlay;

/** Highlight rows saved in IndexedDB (database "reader"), live ones only. */
const savedHighlights = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ text: string; span: { start: number; end: number } }[]>((resolve, reject) => {
        const open = indexedDB.open("reader");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction("highlights").objectStore("highlights").getAll();
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            db.close();
            resolve((req.result as { text: string; span: { start: number; end: number }; deletedAt?: string }[]).filter((h) => !h.deletedAt));
          };
        };
      }),
  );

async function openHighlightsTab(page: Page) {
  await sidebar(page).getByRole("tab", { name: "Highlights" }).click();
}

/** Waits out the tab bar's color transition, so screenshots show the final state. */
async function tabsSettled(page: Page) {
  await expect(sidebar(page).getByRole("tab", { name: "Chapters" })).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
}

async function setSelectMode(page: Page, mode: "Instant Copy" | "Instant Highlight") {
  await page.getByRole("button", { name: mode }).click();
  await expect(page.getByRole("button", { name: mode })).toHaveAttribute("aria-pressed", "true");
}

/**
 * Review Focus 2: the drawn overlay covers exactly `texts`, every drawn rectangle sits where the
 * text is now (so the drawing was redone after the layout change), and the highlight is on screen.
 */
async function expectDrawn(page: Page, texts: string[]) {
  await expect(async () => {
    const entries = await overlay(page);
    expect(entries.map((e) => e.text).sort()).toEqual([...texts].sort());
    for (const e of entries) {
      expect(e.live.length).toBeGreaterThan(0);
      expect(e.drawn.length).toBe(e.live.length);
      e.drawn.forEach((r, i) => r.forEach((v, k) => expect(Math.abs(v - e.live[i][k])).toBeLessThan(1)));
      expect(e.visible).toBe(true);
    }
  }).toPass({ timeout: 10_000 });
}

test("Instant Highlight: create, split and merge, listed in the Highlights tab", async ({ page }) => {
  await openAtPhrase(page);
  await openHighlightsTab(page);
  await expect(sidebar(page)).toContainText("No highlights yet");

  await select(page, PHRASE);
  await expect(cardTexts(page)).toHaveText([PHRASE]);
  await expect(cards(page).first()).toContainText(META);
  await expectDrawn(page, [PHRASE]);
  await expect.poll(() => hasSelection(page)).toBe(false); // the selection clears after the action

  // Inside a highlight: only the selected part is removed, the highlight splits in two.
  await select(page, "universally", PHRASE);
  await expect(cardTexts(page)).toHaveText(["truth", "acknowledged"]);
  await expectDrawn(page, ["truth", "acknowledged"]);
  // Exact stored text (toHaveText ignores edge whitespace): the split leaves no stray spaces.
  await expect.poll(async () => (await savedHighlights(page)).map((h) => h.text).sort()).toEqual(["acknowledged", "truth"]);

  // Partly on a highlight, partly on plain text: one merged highlight.
  await select(page, "acknowledged, that a single");
  await expect(cardTexts(page)).toHaveText(["truth", "acknowledged, that a single"]);

  // Spanning two highlights with plain text between: everything merges into one.
  await select(page, PHRASE);
  await expect(cardTexts(page)).toHaveText(["truth universally acknowledged, that a single"]);
  await expectDrawn(page, ["truth universally acknowledged, that a single"]);
  await expect.poll(async () => (await savedHighlights(page)).map((h) => h.text)).toEqual([
    "truth universally acknowledged, that a single",
  ]);

  await tabsSettled(page);
  await page.screenshot({ path: shot("highlights-tab.png") });
});

test("a selection that only touches a highlight's edge is not an overlap", async ({ page }) => {
  await openAtPhrase(page);
  await openHighlightsTab(page);
  await select(page, "acknowledged", PHRASE);
  await expect(cardTexts(page)).toHaveText(["acknowledged"]);
  // ", that" starts exactly where "acknowledged" ends: a new highlight, not a merge.
  await select(page, ", that", "acknowledged, that");
  await expect(cardTexts(page)).toHaveText(["acknowledged", ", that"]);
});

test("another pointerup before the selection clears doesn't undo the highlight", async ({ page }) => {
  await openAtPhrase(page);
  await openHighlightsTab(page);
  // Both pointerups see the same selection: the selection is only cleared once the save is done.
  await select(page, PHRASE, PHRASE, 2);
  await expect(cardTexts(page)).toHaveText([PHRASE]);
  await page.waitForTimeout(300); // let a second (wrong) toggle land, if there is one
  await expect(cardTexts(page)).toHaveText([PHRASE]);
  expect((await savedHighlights(page)).map((h) => h.text)).toEqual([PHRASE]);
});

test("selecting exactly a highlighted phrase again removes the highlight", async ({ page }) => {
  await openAtPhrase(page);
  await openHighlightsTab(page);
  await select(page, PHRASE);
  await expect(cardTexts(page)).toHaveText([PHRASE]);
  await select(page, PHRASE);
  await expect(sidebar(page)).toContainText("No highlights yet");
  await expect.poll(() => savedHighlights(page)).toEqual([]);
  await expect.poll(() => overlay(page)).toEqual([]);
});

test("an error while applying a selection shows a toast and doesn't block the next one", async ({ page }) => {
  await openAtPhrase(page);
  await openHighlightsTab(page);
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
  await select(page, PHRASE);
  await expect(page.getByText("Couldn't save the highlight.", { exact: true })).toBeVisible();
  await expect.poll(() => hasSelection(page)).toBe(false);
  expect(await savedHighlights(page)).toEqual([]);

  await select(page, PHRASE);
  await expect(cardTexts(page)).toHaveText([PHRASE]);
  expect((await savedHighlights(page)).map((h) => h.text)).toEqual([PHRASE]);
});

test("clicking a highlight card goes to it", async ({ page }) => {
  // One page: with the side arrows gone the text area is wider, and in two pages the footer can
  // still show the previous chapter after the jump (CLAUDE.md, Gotchas).
  await page.addInitScript(() => {
    if (!localStorage.getItem("reader-settings-v1"))
      localStorage.setItem("reader-settings-v1", JSON.stringify({ state: { pages: 1 }, version: 0 }));
  });
  await openAtPhrase(page);
  await openHighlightsTab(page);
  await select(page, PHRASE);
  await expect(cardTexts(page)).toHaveText([PHRASE]);
  await sidebar(page).getByRole("tab", { name: "Chapters" }).click();
  await page.getByTestId("toc-entry").filter({ hasText: "CHAPTER III" }).click();
  await expect(chapterLabel(page)).toContainText("CHAPTER III", { timeout: 15_000 });
  await openHighlightsTab(page);
  await cards(page).first().click();
  await expect(pageCount(page)).toHaveText(new RegExp(`^(${TRUTH_PAGE - 1}|${TRUTH_PAGE})/${TOTAL_PAGES}$`), { timeout: 15_000 });
  await expectDrawn(page, [PHRASE]);
});

test("Review Focus 2: a highlight stays on the same words after text size, font, page mode and reload", async ({ page }) => {
  // Wide enough for two pages next to the pinned sidebar.
  await page.setViewportSize({ width: 1600, height: 900 });
  await openAtPhrase(page);
  await openHighlightsTab(page);
  await select(page, PHRASE);
  await expect(cardTexts(page)).toHaveText([PHRASE]);
  await expectDrawn(page, [PHRASE]);

  const backToHighlight = async () => {
    // Layout changes can move the reported position back a little (Task 7); go to the highlight.
    await cards(page).first().click();
    await expect(pageCount(page)).toHaveText(new RegExp(`^(${TRUTH_PAGE - 1}|${TRUTH_PAGE})/${TOTAL_PAGES}$`), { timeout: 15_000 });
  };

  await page.getByRole("button", { name: "Larger text" }).click();
  await page.getByRole("button", { name: "Larger text" }).click();
  await expect(page.getByTestId("text-size")).toHaveText("120%");
  await backToHighlight();
  await expectDrawn(page, [PHRASE]);

  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("menuitemradio", { name: "Literata", exact: true }).click();
  await page.keyboard.press("Escape");
  await backToHighlight();
  await expectDrawn(page, [PHRASE]);

  await page.getByRole("button", { name: "1 page" }).click();
  await backToHighlight();
  await expectDrawn(page, [PHRASE]);

  await page.getByRole("button", { name: "2 pages" }).click();
  await backToHighlight();
  await expectDrawn(page, [PHRASE]);

  await page.reload();
  await expect(pageCount(page)).toHaveText(ANY_COUNT, { timeout: 15_000 });
  await openHighlightsTab(page);
  await expect(cardTexts(page)).toHaveText([PHRASE]);
  await backToHighlight();
  await expectDrawn(page, [PHRASE]);
});

test("Instant Copy copies the selection, shows Copied and makes no highlight", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openAtPhrase(page);
  await setSelectMode(page, "Instant Copy");
  await openHighlightsTab(page);

  await select(page, PHRASE);
  await expect(page.getByText("Copied", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(PHRASE);
  await expect.poll(() => hasSelection(page)).toBe(false);
  await expect(sidebar(page)).toContainText("No highlights yet");
  expect(await savedHighlights(page)).toEqual([]);
  expect(await overlay(page)).toEqual([]);

  // The mode is remembered.
  await page.reload();
  await expect(pageCount(page)).toHaveText(ANY_COUNT, { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Instant Copy" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Instant Highlight" })).toHaveAttribute("aria-pressed", "false");
});

test("Review Focus 4: a denied clipboard shows Couldn't copy", async ({ page }) => {
  await openAtPhrase(page);
  await setSelectMode(page, "Instant Copy");
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "writeText", {
      configurable: true,
      value: () => Promise.reject(new DOMException("Write permission denied.", "NotAllowedError")),
    });
  });
  await select(page, PHRASE);
  await expect(page.getByText("Couldn't copy", { exact: true })).toBeVisible();
  await expect.poll(() => hasSelection(page)).toBe(false);
  expect(await savedHighlights(page)).toEqual([]);
});

test("Review Focus 4: a whitespace-only selection creates no highlight", async ({ page }) => {
  await openAtPhrase(page);
  await openHighlightsTab(page);
  await select(page, null);
  // Then a real selection, so we know selections are being handled at all.
  await select(page, PHRASE);
  await expect(cardTexts(page)).toHaveText([PHRASE]);
  expect((await savedHighlights(page)).map((h) => h.text)).toEqual([PHRASE]);
});

test("copy and highlight are separate buttons", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openAtPhrase(page);
  const copy = page.getByRole("button", { name: "Instant Copy" });
  const highlight = page.getByRole("button", { name: "Instant Highlight" });
  await expect(copy).toBeVisible();
  await expect(highlight).toBeVisible();
  await expect(page.getByRole("button", { name: "Select mode" })).toHaveCount(0);
  await expect(highlight).toHaveAttribute("aria-pressed", "true"); // the default
  await expect(copy).toHaveAttribute("aria-pressed", "false");
  await openHighlightsTab(page);

  await copy.click();
  await expect(copy).toHaveAttribute("aria-pressed", "true");
  await expect(highlight).toHaveAttribute("aria-pressed", "false");
  await page.getByTestId("top-bar").screenshot({ path: shot("ui-17-select-buttons.png") });
  await select(page, PHRASE);
  await expect(page.getByText("Copied", { exact: true })).toBeVisible();
  expect(await overlay(page)).toEqual([]);
  expect(await savedHighlights(page)).toEqual([]);

  await highlight.click();
  await expect(highlight).toHaveAttribute("aria-pressed", "true");
  await expect(copy).toHaveAttribute("aria-pressed", "false");
  await select(page, PHRASE);
  await expect(cardTexts(page)).toHaveText([PHRASE]);
  await expectDrawn(page, [PHRASE]);

  // Pressing the pressed button keeps the mode: there is no "neither" state.
  await highlight.click();
  await expect(highlight).toHaveAttribute("aria-pressed", "true");
});

test("dark theme: select buttons and highlights tab", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openAtPhrase(page);
  await openHighlightsTab(page);
  await select(page, PHRASE);
  await expect(cardTexts(page)).toHaveText([PHRASE]);
  await expectDrawn(page, [PHRASE]);
  await tabsSettled(page);
  await page.screenshot({ path: shot("highlights-tab-dark.png") });
  await page.getByRole("button", { name: "Instant Copy" }).click();
  await expect(page.getByRole("button", { name: "Instant Copy" })).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("top-bar").screenshot({ path: shot("ui-17-select-buttons-dark.png") });
});

// Review Focus: the highlight is an SVG layer over the text; the blend mode must keep the glyphs.
// Reads real screenshot pixels, so it also proves the blend reaches into the book iframe.
for (const theme of ["dark", "light"] as const) {
  test(`highlighted text keeps its colour (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await openAtPhrase(page);
    await select(page, PHRASE);
    await expectDrawn(page, [PHRASE]);
    await page.mouse.move(0, 0); // no hover styling over the text
    // The book iframe sits in foliate's closed shadow DOM, so reach it through its Frame.
    const bookFrame = page.frames().find((f) => f !== page.mainFrame());
    const frame = await (await bookFrame!.frameElement()).boundingBox();
    const [x, y, width, height] = (await overlay(page))[0].live[0];
    const clip = { x: frame!.x + x, y: frame!.y + y, width, height };
    await page.screenshot({ path: shot(`ui-03-highlight-${theme}.png`) });

    const { brightest, darkest } = await extremes(page, clip);
    const expected = theme === "dark" ? [0xe8, 0xe6, 0xe3] : [0x2b, 0x26, 0x22];
    const actual = theme === "dark" ? brightest : darkest;
    actual.forEach((v, i) => expect(Math.abs(v - expected[i])).toBeLessThanOrEqual(20));
  });
}
