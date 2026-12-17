import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// Fixture facts: "truth universally acknowledged" is in section 1 at absolute offset 29959,
// on virtual page 20, right after the "Chapter I." heading (fixture-facts.md).
const PHRASE = "truth universally acknowledged";
const PHRASE_OFFSET = 29959;
const META = "Chapter I. · p. 20";

const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);
const shot = (name: string) => path.resolve(__dirname, "__screenshots__", name);
const footer = (page: Page) => page.getByTestId("reader-footer");
const sidebar = (page: Page) => page.getByTestId("sidebar");
const cards = (page: Page) => page.getByTestId("highlight-card");
const cardTexts = (page: Page) => page.getByTestId("highlight-text");

type OverlayEntry = { text: string; drawn: number[][]; live: number[][]; visible: boolean };
type TestHook = {
  goTo(target: { charOffset: number } | { cfi: string }): Promise<void>;
  highlightOverlay(): OverlayEntry[];
};
declare global {
  interface Window {
    __readerTest?: TestHook;
  }
}

/** Imports Pride and Prejudice into an empty library, opens it and shows the first sentence. */
async function openAtPhrase(page: Page) {
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await expect(footer(page)).toContainText("of 489", { timeout: 15_000 });
  await goToPhrase(page);
}

async function goToPhrase(page: Page) {
  await page.waitForFunction(() => !!window.__readerTest);
  await page.evaluate((charOffset) => window.__readerTest!.goTo({ charOffset }), PHRASE_OFFSET);
  await expect(footer(page)).toContainText("p. 20 of 489", { timeout: 15_000 });
}

/**
 * Selects `phrase` (whitespace-insensitive) in the shown section of the book iframe: its first
 * occurrence inside the first match of `context` (default: the phrase itself), then dispatches the events foliate-reader listens for (selectionchange, pointerup).
 * `phrase` = null selects the first whitespace-only text node instead.
 */
async function select(page: Page, phrase: string | null, context = phrase, pointerups = 1) {
  const found = await page.evaluate(
    async ([phrase, context, pointerups]) => {
      const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
      const doc = view?.renderer?.getContents()[0]?.doc;
      if (!doc) return false;
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      const nodes: Text[] = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
      const range = doc.createRange();
      if (phrase === null) {
        const ws = nodes.find((t) => t.data.length > 0 && !t.data.trim());
        if (!ws) return false;
        range.selectNodeContents(ws);
      } else {
        // Concatenate the text nodes and match with flexible whitespace, then map back to nodes.
        const starts: number[] = [];
        let all = "";
        for (const t of nodes) {
          starts.push(all.length);
          all += t.data;
        }
        const pattern = (t: string) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"));
        const outer = pattern(context ?? phrase).exec(all);
        const inner = outer && pattern(phrase).exec(outer[0]);
        if (!outer || !inner) return false;
        const m = { index: outer.index + inner.index, 0: inner[0] };
        const at = (pos: number, end: boolean): [Node, number] => {
          let i = nodes.length - 1;
          while (i > 0 && (end ? starts[i] >= pos : starts[i] > pos)) i--;
          return [nodes[i], pos - starts[i]];
        };
        range.setStart(...at(m.index, false));
        range.setEnd(...at(m.index + m[0].length, true));
      }
      const sel = doc.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
      doc.dispatchEvent(new Event("selectionchange"));
      for (let i = 0; i < pointerups; i++) doc.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
      // The reader reads the selection on a setTimeout(0) after pointerup; timers run in order,
      // so once ours fires, it has seen this selection (and the next select() can't race it).
      await new Promise((r) => setTimeout(r, 0));
      return true;
    },
    [phrase, context, pointerups] as const,
  );
  expect(found, `phrase ${JSON.stringify(phrase)} not found in the shown section`).toBe(true);
}

/** Is there a text selection left in the book iframe? */
const hasSelection = (page: Page) =>
  page.evaluate(() => {
    const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
    const sel = view?.renderer?.getContents()[0]?.doc.getSelection();
    return !!sel && !sel.isCollapsed;
  });

const overlay = (page: Page) => page.evaluate(() => window.__readerTest?.highlightOverlay() ?? []);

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
  await page.getByRole("button", { name: "Select mode" }).click();
  await page.getByRole("menuitem", { name: mode }).click();
  await expect(page.getByRole("menu")).toBeHidden();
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
  await openAtPhrase(page);
  await openHighlightsTab(page);
  await select(page, PHRASE);
  await expect(cardTexts(page)).toHaveText([PHRASE]);
  await sidebar(page).getByRole("tab", { name: "Chapters" }).click();
  await page.getByTestId("toc-entry").filter({ hasText: "CHAPTER III" }).click();
  await expect(footer(page)).toContainText("CHAPTER III", { timeout: 15_000 });
  await openHighlightsTab(page);
  await cards(page).first().click();
  await expect(footer(page)).toContainText(/p\. (19|20) of 489/, { timeout: 15_000 });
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
    await expect(footer(page)).toContainText(/p\. (19|20) of 489/, { timeout: 15_000 });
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
  await expect(footer(page)).toContainText("of 489", { timeout: 15_000 });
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
  await expect(footer(page)).toContainText("of 489", { timeout: 15_000 });
  await page.getByRole("button", { name: "Select mode" }).click();
  await expect(page.getByRole("menuitem", { name: "Instant Copy" })).toHaveAttribute("data-active", "true");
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

test("the select-mode menu shows both modes with the active one marked", async ({ page }) => {
  await openAtPhrase(page);
  const button = page.getByRole("button", { name: "Select mode" });
  await expect(button).toHaveAttribute("data-mode", "highlight");
  await button.click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem")).toHaveText(["Instant Copy", "Instant Highlight"]);
  await expect(menu.getByRole("menuitem", { name: "Instant Highlight" })).toHaveAttribute("data-active", "true");
  await expect(menu.getByRole("menuitem", { name: "Instant Copy" })).not.toHaveAttribute("data-active", "true");
  await expect(menu).toHaveCSS("opacity", "1");
  await page.screenshot({ path: shot("select-menu.png") });
  await menu.getByRole("menuitem", { name: "Instant Copy" }).click();
  await expect(button).toHaveAttribute("data-mode", "copy");
});

test("dark theme: select menu and highlights tab", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openAtPhrase(page);
  await openHighlightsTab(page);
  await select(page, PHRASE);
  await expect(cardTexts(page)).toHaveText([PHRASE]);
  await expectDrawn(page, [PHRASE]);
  await tabsSettled(page);
  await page.screenshot({ path: shot("highlights-tab-dark.png") });
  await page.getByRole("button", { name: "Select mode" }).click();
  await expect(page.getByRole("menu")).toHaveCSS("opacity", "1");
  await page.screenshot({ path: shot("select-menu-dark.png") });
});
