import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { textContrast } from "./contrast";
import { select } from "./book-select";
import { ANY_COUNT, TRUTH_OFFSET } from "./fixture-facts";
import { highlightOverlay, readerGoTo } from "./reader-hook";

// The phone layout (#19–#23): below 768 px the reader has its own top and bottom bars, a
// full-page contents view instead of the sidebar, and no Go back pill.

const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);
const shot = (name: string) => path.resolve(__dirname, "__screenshots__", name);
const PHONE = { width: 390, height: 844 };

const topBar = (page: Page) => page.getByTestId("top-bar");
const bottomBar = (page: Page) => page.getByTestId("bottom-bar");
const ambientChapter = (page: Page) => page.getByTestId("ambient-chapter");
const ambientPage = (page: Page) => page.getByTestId("ambient-page");
const contents = (page: Page) => page.getByRole("dialog", { name: "Contents" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Imports Pride and Prejudice and opens it at phone size, with today's default settings. */
async function openPhone(page: Page) {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  // No count in the bars on mobile (owner decision 1): the hidden-bars corner holds it.
  await expect(ambientPage(page)).toHaveText(ANY_COUNT, { timeout: 15_000 });
}

/** The accessible names of the buttons inside `loc`, in DOM order. */
const buttonNames = (loc: Locator) =>
  loc.getByRole("button").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label") ?? el.textContent?.trim() ?? ""));

/** The opacity the user sees: the element's own, times every ancestor's. */
const shownOpacity = (loc: Locator) =>
  loc.evaluate((el) => {
    let o = 1;
    for (let n: Element | null = el; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
    return o;
  });

const expectBars = async (page: Page, opacity: 0 | 1) => {
  await expect.poll(() => shownOpacity(topBar(page))).toBe(opacity);
  await expect.poll(() => shownOpacity(bottomBar(page))).toBe(opacity);
};

/** A tap held for 100 ms, like a finger (see reader.spec.ts › reduced motion). */
async function fingerTap(page: Page, { x, y }: { x: number; y: number }) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await page.waitForTimeout(100);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

const centre = async (loc: Locator) => {
  const b = (await loc.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

/** The reader's position (absolute char offset), from the test hook. */
const offset = (page: Page) => page.evaluate(() => window.__readerTest?.relocate()?.charOffset ?? null);

test("top bar: Bookmark, Highlight, Copy and Hide bars, and nothing else", async ({ page }) => {
  await openPhone(page);
  expect(await buttonNames(topBar(page))).toEqual(["Bookmark this page", "Instant Highlight", "Instant Copy", "Hide bars"]);
  await expect(page.getByRole("link", { name: "Library" })).toHaveCount(0);
  await expect(topBar(page).getByRole("heading")).toHaveCount(0);
  await expect(topBar(page)).not.toContainText("Pride");
  for (const name of ["1 page", "2 pages", "Smaller text", "Larger text", "Appearance", "Toggle sidebar"])
    await expect(button(page, name)).toHaveCount(0);
});

test("bottom bar: Contents, Theme, Progress and Reading settings, and no page arrows", async ({ page }) => {
  await openPhone(page);
  expect(await buttonNames(bottomBar(page))).toEqual(["Contents", "Theme", "Progress", "Reading settings"]);
  await expect(button(page, "Previous page")).toHaveCount(0);
  await expect(button(page, "Next page")).toHaveCount(0);
  await expect(page.getByTestId("page-slider")).toHaveCount(0);
});

test("a saved two-page layout still shows one page on a phone", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("reader-settings-v1", JSON.stringify({ state: { pages: 2 }, version: 0 })));
  await openPhone(page);
  await expect
    .poll(() =>
      page.evaluate(
        () => (document.querySelector("foliate-view") as (Element & { renderer?: Element }) | null)?.renderer?.getAttribute("max-column-count") ?? null,
      ),
    )
    .toBe("1");
});

test("every bar control is at least 44×44", async ({ page }) => {
  await openPhone(page);
  const controls = page.locator('[data-testid="top-bar"] button, [data-testid="bottom-bar"] button');
  expect(await controls.count()).toBe(8);
  for (const b of await controls.all()) {
    const box = (await b.boundingBox())!;
    const name = (await b.getAttribute("aria-label")) ?? "";
    expect(box.width, name).toBeGreaterThanOrEqual(44);
    expect(box.height, name).toBeGreaterThanOrEqual(44);
  }
});

test("every control in the contents view is at least 44×44, on every tab and in search", async ({ page }) => {
  await openPhone(page);
  // A highlight and a bookmark, so those tabs have rows (and a bookmark has its ✕).
  await readerGoTo(page, { charOffset: TRUTH_OFFSET });
  await expect.poll(() => offset(page)).toBeGreaterThan(TRUTH_OFFSET - 3000);
  await button(page, "Instant Highlight").click();
  await select(page, "truth universally acknowledged");
  await expect.poll(async () => (await highlightOverlay(page)).length).toBe(1);
  await button(page, "Bookmark this page").click();
  await expect(button(page, "Bookmark this page")).toHaveAttribute("aria-pressed", "true");

  const dialog = contents(page);
  /** Every button, tab, checkbox row and text field in the contents view is at least 44×44. */
  const expectTargets = async (where: string, atLeast: number) => {
    const targets = dialog.locator("button, label, input[type=text]");
    expect(await targets.count(), where).toBeGreaterThanOrEqual(atLeast);
    for (const t of await targets.all()) {
      const box = (await t.boundingBox())!;
      const name = `${where}: ${(await t.getAttribute("aria-label")) ?? (await t.innerText()).slice(0, 30)}`;
      expect(box.width, name).toBeGreaterThanOrEqual(44);
      expect(box.height, name).toBeGreaterThanOrEqual(44);
    }
  };

  await button(page, "Contents").click();
  await expect(dialog.getByTestId("toc-entry").first()).toBeVisible();
  await expectTargets("chapters", 10); // toolbar, ⓘ, chapter rows, tabs
  await dialog.getByRole("tab", { name: "Highlights" }).click();
  await expect(dialog.getByTestId("highlight-card")).toHaveCount(1);
  await expectTargets("highlights", 7);
  await dialog.getByRole("tab", { name: "Bookmarks" }).click();
  await expect(dialog.getByTestId("bookmark-entry")).toHaveCount(1);
  await expectTargets("bookmarks", 8);
  await dialog.getByRole("button", { name: "Search", exact: true }).click();
  await dialog.getByRole("searchbox", { name: "Search in book" }).fill("truth universally");
  await dialog.getByRole("button", { name: "Search options" }).click();
  await expect(dialog.getByTestId("search-card").first()).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Clear search" })).toBeVisible();
  await expectTargets("search", 10); // toolbar, field, clear, options, 2 checkboxes, a group, a card, tabs
});

test("no x/x count in either bar while they are shown (owner decision 1)", async ({ page }) => {
  await openPhone(page);
  await expectBars(page, 1);
  for (const bar of [topBar(page), bottomBar(page)]) expect(await bar.innerText()).not.toMatch(/\d+\s*\/\s*\d+/);
  // The corner count exists, but is faded out while the bars are shown.
  await expect.poll(() => shownOpacity(ambientPage(page))).toBe(0);
});

test.describe("reduced motion", () => {
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: "reduce" }));

  test("✕ hides both bars; a finger tap on the top zone brings them back without pressing a button", async ({ page }) => {
    await openPhone(page);
    const bookmark = page.getByTestId("bookmark-toggle");
    await expect(bookmark).toBeEnabled();
    // Where the user saw the Bookmark button: after the ✕ the tap lands there.
    const at = await centre(bookmark);
    await button(page, "Hide bars").click();
    await expectBars(page, 0);
    // The click handed focus to the book, not left on an invisible button.
    await expect(page.getByTestId("book-area")).toBeFocused();
    await fingerTap(page, at);
    await expectBars(page, 1);
    await page.waitForTimeout(1000);
    await expect(bookmark).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("page-bookmark-marker")).toHaveCount(0);
  });
});

test("keyboard ✕: focus moves to the book, and Shift+Tab can't reach an invisible bar button", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openPhone(page);
  const hide = button(page, "Hide bars");
  await hide.focus();
  // Keyboard focus (:focus-visible) as a Tab would give it, not a programmatic one.
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(hide).toBeFocused();
  await page.keyboard.press("Enter");
  await expectBars(page, 0);
  await expect(page.getByTestId("book-area")).toBeFocused();

  // Back into the top bar from the book: whatever gets focus there must be visible, so Enter
  // can never press a button the user can't see.
  // The top bar comes right before the book in tab order, so Shift+Tab lands on ✕ again.
  await page.keyboard.press("Shift+Tab");
  await expect(hide).toBeFocused();
  await expectBars(page, 1);
});

test("✕ on a phone doesn't carry over: resizing to desktop with the sidebar pinned shows the bars", async ({ page }) => {
  await openPhone(page);
  await button(page, "Hide bars").click();
  await expectBars(page, 0);
  await page.setViewportSize({ width: 1260, height: 766 });
  await expect(button(page, "Toggle sidebar")).toBeAttached();
  await expect(page.getByTestId("sidebar")).toBeVisible(); // the saved default: open and pinned
  await expectBars(page, 1);
});

test("a desktop Go back pill doesn't come back after a round trip through the phone layout", async ({ page }) => {
  await openPhone(page);
  await page.setViewportSize({ width: 1260, height: 766 });
  const sidebar = page.getByTestId("sidebar");
  await expect(sidebar).toBeVisible();
  const pill = page.getByTestId("go-back-pill");
  await sidebar.getByTestId("toc-entry").filter({ hasText: "CHAPTER III" }).getByRole("button").click();
  await expect(pill).toBeVisible();
  // To a phone (no pill there, #21), read on, and back to desktop well within the pill's 5 s.
  await page.setViewportSize(PHONE);
  await expect(pill).toHaveCount(0);
  await page.keyboard.press("Space");
  await page.setViewportSize({ width: 1260, height: 766 });
  await expect(sidebar).toBeVisible();
  // Not toHaveCount(0), which retries: a stale pill would pass it by timing out on its own.
  for (let i = 0; i < 5; i++) {
    expect(await pill.count(), `${i * 200} ms after the return`).toBe(0);
    await page.waitForTimeout(200);
  }
});

test("Contents opens a full-screen view with the chapters and the tabs at the bottom", async ({ page }) => {
  await openPhone(page);
  await expect(page.getByTestId("sidebar")).toHaveCount(0);
  await button(page, "Contents").click();
  const dialog = contents(page);
  await expect(dialog).toBeVisible();
  // The modal hides the rest of the page from assistive tech, ☰ included.
  await expect(page.getByRole("button", { name: "Contents", exact: true, includeHidden: true })).toHaveAttribute("aria-expanded", "true");
  await expect(dialog).toHaveAttribute("aria-modal", "true");
  expect(await dialog.boundingBox()).toEqual({ x: 0, y: 0, ...PHONE });
  await expect(dialog.getByTestId("toc-entry").first()).toBeVisible();
  const tabs = dialog.getByRole("tablist");
  expect(await tabs.getByRole("tab").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")))).toEqual([
    "Chapters",
    "Highlights",
    "Bookmarks",
  ]);
  const tabsBox = (await tabs.boundingBox())!;
  expect(tabsBox.y + tabsBox.height).toBeCloseTo(PHONE.height, 0);
  await expect(dialog.getByRole("button", { name: "Close contents" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Search" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Library" })).toHaveCount(0);
  await expect(page.getByTestId("sidebar")).toHaveCount(0);
  await page.screenshot({ path: shot("ui-18-contents-light.png") });
});

test("Contents traps focus, closes with Escape and ✕, and gives focus back to ☰", async ({ page }) => {
  await openPhone(page);
  const menu = button(page, "Contents");
  await menu.click();
  await expect(contents(page)).toBeVisible();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]")), `Tab ${i + 1}`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(contents(page)).toHaveCount(0);
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute("aria-expanded", "false");

  await menu.click();
  await contents(page).getByRole("button", { name: "Close contents" }).click();
  await expect(contents(page)).toHaveCount(0);
  await expect(menu).toBeFocused();
});

test("a chapter jump closes Contents, focuses the book and shows no Go back pill (#21)", async ({ page }) => {
  await openPhone(page);
  await expect.poll(() => offset(page)).not.toBeNull();
  const before = (await offset(page))!;
  await button(page, "Contents").click();
  await contents(page).getByTestId("toc-entry").filter({ hasText: "CHAPTER III" }).getByRole("button").click();
  await expect(contents(page)).toHaveCount(0);
  await expect.poll(() => offset(page)).toBeGreaterThan(before + 10_000);
  await expect(page.getByTestId("book-area")).toBeFocused();
  await expect(ambientChapter(page)).toContainText("CHAPTER III");
  await page.waitForTimeout(500);
  await expect(page.getByTestId("go-back-pill")).toHaveCount(0);
});

test("panels: each toggles, one at a time, opening upward from the icon row over the page", async ({ page }) => {
  await openPhone(page);
  const area = page.getByTestId("book-area");
  const areaBox = await area.boundingBox();
  const names = ["Theme", "Progress", "Reading settings"] as const;
  for (const name of names) {
    await button(page, name).click();
    for (const other of names) await expect(button(page, other)).toHaveAttribute("aria-expanded", String(other === name));
    const panel = page.getByTestId("mobile-panel");
    await expect(panel).toBeVisible();
    await expect.poll(() => shownOpacity(panel)).toBe(1);
    const p = (await panel.boundingBox())!;
    const row = (await page.getByTestId("bar-zone-bottom").boundingBox())!;
    expect(p.height).toBeGreaterThan(0);
    expect(Math.abs(p.y + p.height - row.y), `${name} panel's bottom edge touches the icon row`).toBeLessThanOrEqual(1);
    expect(await area.boundingBox(), "the book area keeps its size").toEqual(areaBox);
  }
  // Pressing the open panel's button closes it.
  await button(page, "Reading settings").click();
  for (const name of names) await expect(button(page, name)).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("mobile-panel")).toHaveCount(0);
  // Opening Contents closes an open panel.
  await button(page, "Theme").click();
  await button(page, "Contents").click();
  await page.keyboard.press("Escape");
  await expect(button(page, "Theme")).toHaveAttribute("aria-expanded", "false");
});

test("resizing to desktop with Contents or a panel open leaves nothing behind (Review Focus 1)", async ({ page }) => {
  await openPhone(page);
  await button(page, "Theme").click();
  await button(page, "Contents").click();
  await expect(contents(page)).toBeVisible();

  await page.setViewportSize({ width: 1260, height: 766 });
  await expect(contents(page)).toHaveCount(0);
  await expect(page.getByTestId("mobile-panel")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Library" })).toBeVisible();
  await expect(button(page, "Toggle sidebar")).toBeVisible();
  await expect(button(page, "Next page")).toBeVisible();
  await expect(page.getByTestId("page-count")).toHaveText(ANY_COUNT);
  await expect(page.getByTestId("sidebar")).toBeVisible(); // the saved default: open and pinned
  // Nothing left inert or hidden from assistive tech by the closed modal.
  for (const id of ["top-bar", "bottom-bar", "book-area", "sidebar"])
    expect(await page.getByTestId(id).evaluate((el) => !!el.closest("[inert], [aria-hidden=true]")), id).toBe(false);
  await page.getByTestId("sidebar").getByTestId("toc-entry").first().getByRole("button").click();
  await expect(page.getByTestId("page-count")).toHaveText(ANY_COUNT);

  // And back: the phone layout starts with everything closed.
  await page.setViewportSize(PHONE);
  await expect(button(page, "Contents")).toHaveAttribute("aria-expanded", "false");
  await expect(contents(page)).toHaveCount(0);
  await expect(page.getByTestId("mobile-panel")).toHaveCount(0);
  await expect(page.getByTestId("sidebar")).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  test(`${theme}: bars hidden show only the chapter top-left and the count bottom-right (#23)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await openPhone(page);
    await readerGoTo(page, { charOffset: 100_000 });
    await expect(ambientChapter(page)).toHaveText(/\S/);
    await page.waitForTimeout(700);
    await page.screenshot({ path: shot(`ui-18-mobile-${theme}.png`) });

    await button(page, "Hide bars").click();
    await expectBars(page, 0);
    const area = (await page.getByTestId("book-area").boundingBox())!;
    const chapter = (await ambientChapter(page).boundingBox())!;
    const count = (await ambientPage(page).boundingBox())!;
    const zoneTop = (await page.getByTestId("bar-zone-top").boundingBox())!;
    const zoneBottom = (await page.getByTestId("bar-zone-bottom").boundingBox())!;

    // Chapter: top-left, left-aligned. Count: bottom-right.
    expect(chapter.x - area.x).toBeGreaterThanOrEqual(0);
    expect(chapter.x - area.x).toBeLessThanOrEqual(24);
    expect(chapter.y).toBeGreaterThanOrEqual(zoneTop.y);
    expect(chapter.y + chapter.height).toBeLessThanOrEqual(zoneTop.y + zoneTop.height);
    expect(await ambientChapter(page).evaluate((el) => getComputedStyle(el).textAlign)).toMatch(/^(left|start)$/);
    expect(area.x + area.width - (count.x + count.width)).toBeGreaterThanOrEqual(0);
    expect(area.x + area.width - (count.x + count.width)).toBeLessThanOrEqual(24);
    expect(count.y).toBeGreaterThanOrEqual(zoneBottom.y);

    for (const loc of [ambientChapter(page), ambientPage(page)]) {
      const style = await loc.evaluate((el) => {
        const probe = document.createElement("span");
        probe.className = "text-muted-foreground";
        document.body.append(probe);
        const muted = getComputedStyle(probe).color;
        probe.remove();
        return { size: getComputedStyle(el).fontSize, color: getComputedStyle(el).color, muted };
      });
      expect(style.size).toBe("11px");
      expect(style.color).toBe(style.muted);
      expect(await shownOpacity(loc)).toBe(1);
      expect(await textContrast(loc, "reading")).toBeGreaterThanOrEqual(4.5);
    }

    // Nothing else shows in either zone: only the two ambient texts have any visible text.
    const visibleTexts = await page.evaluate(() =>
      ["bar-zone-top", "bar-zone-bottom"].flatMap((id) => {
        const zone = document.querySelector(`[data-testid="${id}"]`)!;
        const out: string[] = [];
        const walker = document.createTreeWalker(zone, NodeFilter.SHOW_ELEMENT);
        for (let n = walker.nextNode() as Element | null; n; n = walker.nextNode() as Element | null) {
          if (n.children.length > 0 && !(n instanceof SVGElement)) continue;
          let o = 1;
          for (let a: Element | null = n; a; a = a.parentElement) o *= parseFloat(getComputedStyle(a).opacity);
          if (o > 0) out.push(n.getAttribute("data-testid") ?? n.tagName);
        }
        return out;
      }),
    );
    expect(visibleTexts.sort()).toEqual(["ambient-chapter", "ambient-page"]);
    await page.screenshot({ path: shot(`ui-18-hidden-${theme}.png`) });
  });
}

test("dark: the contents view (screenshot)", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openPhone(page);
  await button(page, "Contents").click();
  await expect(contents(page).getByTestId("toc-entry").first()).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("ui-18-contents-dark.png") });
});

// ---- #20: the theme, progress and reading-settings panels ----

const panel = (page: Page) => page.getByTestId("mobile-panel");
const radios = (loc: Locator) => loc.getByRole("radio");

/** A computed style of the book iframe's body or first paragraph (see appearance.spec.ts). */
const bookStyle = (page: Page, target: "body" | "p", prop: "backgroundColor" | "fontFamily" | "fontSize") =>
  page.evaluate(
    ([t, p]) => {
      const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
      const doc = view?.renderer?.getContents()[0]?.doc;
      const el = doc?.querySelector(t);
      return doc && el && doc.defaultView ? (doc.defaultView.getComputedStyle(el) as unknown as Record<string, string>)[p] : "";
    },
    [target, prop] as const,
  );

/** Puts the reader on a page with text (the book opens on an image-only cover). */
async function onText(page: Page) {
  await readerGoTo(page, { charOffset: 100_000 });
  await expect.poll(() => bookStyle(page, "p", "fontFamily")).not.toBe("");
}

test("theme panel: a Color title and exactly Light and Dark; Dark turns the app and the book dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openPhone(page);
  await button(page, "Theme").click();
  await expect(panel(page)).toContainText("Color");
  const group = panel(page).getByRole("radiogroup", { name: "Color" });
  expect(await radios(group).evaluateAll((els) => els.map((e) => e.textContent?.trim()))).toEqual(["Light", "Dark"]);
  // A saved "system" theme on a light phone checks Light (owner decision 3).
  await expect(group.getByRole("radio", { name: "Light" })).toHaveAttribute("aria-checked", "true");
  await group.getByRole("radio", { name: "Dark" }).click();
  await expect(group.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
  await expect(group.getByRole("radio", { name: "Light" })).toHaveAttribute("aria-checked", "false");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect.poll(() => bookStyle(page, "body", "backgroundColor")).toBe("rgb(31, 31, 31)");
  // Saved explicitly, not as "system".
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("reader-settings-v1")!).state.theme)).toBe("dark");
});

test("theme panel: a saved 'system' theme on a dark phone checks Dark (owner decision 3)", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openPhone(page);
  await button(page, "Theme").click();
  const group = panel(page).getByRole("radiogroup", { name: "Color" });
  await expect(group.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
  await expect(group.getByRole("radio", { name: "Light" })).toHaveAttribute("aria-checked", "false");
});

test("reading settings: the text-size slider and the font pills change the book", async ({ page }) => {
  await openPhone(page);
  await onText(page);
  const sizeBefore = parseFloat(await bookStyle(page, "p", "fontSize"));
  await button(page, "Reading settings").click();
  await expect(panel(page)).toContainText("Text size");
  await expect(panel(page)).toContainText("Font");
  const size = panel(page).getByRole("slider", { name: "Text size" });
  await expect(size).toHaveAttribute("aria-valuetext", "100%");
  await size.focus();
  await page.keyboard.press("ArrowRight");
  await expect(size).toHaveAttribute("aria-valuetext", "110%");
  await expect(panel(page)).toContainText("110%");
  await expect.poll(async () => parseFloat(await bookStyle(page, "p", "fontSize"))).toBeGreaterThan(sizeBefore);

  const fonts = panel(page).getByRole("radiogroup", { name: "Font" });
  expect(await radios(fonts).evaluateAll((els) => els.map((e) => e.textContent?.trim()))).toEqual([
    "Publisher default",
    "Literata",
    "Georgia",
    "Inter",
    "Atkinson Hyperlegible",
  ]);
  // Each pill is drawn in its own typeface.
  expect(await fonts.getByRole("radio", { name: "Georgia" }).evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Georgia");
  await expect(fonts.getByRole("radio", { name: "Publisher default" })).toHaveAttribute("aria-checked", "true");
  await fonts.getByRole("radio", { name: "Georgia" }).click();
  await expect(fonts.getByRole("radio", { name: "Georgia" })).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => bookStyle(page, "p", "fontFamily")).toContain("Georgia");
  // Arrow keys move between pills (the radio group pattern) and select.
  await page.keyboard.press("ArrowRight");
  await expect(fonts.getByRole("radio", { name: "Inter" })).toBeFocused();
  await expect(fonts.getByRole("radio", { name: "Inter" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(fonts.getByRole("radio", { name: "Georgia" })).toHaveAttribute("aria-checked", "true");

  // The pill row scrolls sideways; the page itself doesn't.
  const row = await fonts.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(row.scroll).toBeGreaterThan(row.client);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // Review Focus 1: the same settings on the desktop side.
  await page.setViewportSize({ width: 1260, height: 766 });
  await expect(page.getByTestId("text-size")).toHaveText("110%");
  await page.getByRole("button", { name: "Appearance" }).click();
  await expect(page.getByRole("menuitemradio", { name: "Georgia", exact: true })).toHaveAttribute("aria-checked", "true");
});

test("progress panel: the count pill and a slider whose thumb shows the percent; keying it jumps the book", async ({ page }) => {
  await openPhone(page);
  await button(page, "Progress").click();
  const count = panel(page).getByTestId("page-count");
  await expect(count).toHaveText(/^\d+ \/ 367$/);
  const thumb = panel(page).getByRole("slider", { name: "Page" });
  await expect(thumb).toHaveAttribute("aria-valuetext", /^Page \d+ of 367$/);
  const percent = panel(page).getByTestId("progress-percent");
  await expect(percent).toHaveText(/^\d+%$/);
  await expect(panel(page).getByRole("button", { name: /page/i })).toHaveCount(0); // no arrows

  // To the middle: Home, then PageUp steps a tenth of the book.
  await thumb.focus();
  await page.keyboard.press("Home");
  await expect(thumb).toHaveAttribute("aria-valuetext", "Page 1 of 367");
  // One step at a time, each jump landed before the next, as a reader would step.
  let target = 1;
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("PageUp");
    target = Number((await thumb.getAttribute("aria-valuetext"))!.match(/^Page (\d+)/)![1]);
    await expect(count).toHaveText(`${target} / 367`);
    await expect.poll(() => offset(page)).toBeGreaterThan((target - 3) * 2000);
  }
  expect(target).toBeGreaterThan(150);
  expect(target).toBeLessThan(220);
  await expect.poll(() => offset(page)).toBeGreaterThan((target - 3) * 2000);
  await expect(count).toHaveText(`${target} / 367`);
  await expect(percent).toHaveText(`${Math.round((((target - 1) * 2000) / 733_276) * 100)}%`);
  await expect(thumb).toBeFocused();
});

test("panels: the bars don't auto-hide while one is open, and Escape closes it", async ({ page }) => {
  // Sidebar not pinned, which turns auto-hide on at desktop sizes. On a phone it is off (owner
  // decision 0, #22), so this also checks that nothing hides the bars under an open panel.
  await page.addInitScript(() =>
    localStorage.setItem("reader-settings-v1", JSON.stringify({ state: { sidebarPinned: false, sidebarOpen: false }, version: 0 })));
  await openPhone(page);
  for (const name of ["Theme", "Progress", "Reading settings"]) {
    await button(page, name).click();
    await expect(panel(page)).toBeVisible();
    await page.mouse.move(195, 400); // over the page, away from the bars
    await page.waitForTimeout(3500);
    await expectBars(page, 1);
    await expect(panel(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(button(page, name)).toHaveAttribute("aria-expanded", "false");
  }
  // Escape with focus inside a panel gives focus back to its button.
  await button(page, "Reading settings").click();
  await panel(page).getByRole("slider", { name: "Text size" }).focus();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(button(page, "Reading settings")).toBeFocused();
});

for (const theme of ["light", "dark"] as const) {
  test(`${theme}: the three panels (screenshots)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await openPhone(page);
    await readerGoTo(page, { charOffset: 540_000 });
    await expect.poll(() => bookStyle(page, "p", "fontFamily")).not.toBe("");
    for (const [name, file] of [
      ["Theme", "theme"],
      ["Progress", "progress"],
      ["Reading settings", "settings"],
    ] as const) {
      await button(page, name).click();
      await expect(panel(page)).toBeVisible();
      await page.waitForTimeout(400);
      await page.screenshot({ path: shot(`ui-19-${file}-${theme}.png`) });
    }
  });
}

// ---- #22: taps and swipes ----

test.describe("taps and swipes (#22)", () => {
  test.use({ hasTouch: true });
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: "reduce" }));

  /** A point in the book area: `fx` is a fraction of its width, `fy` of its height. */
  const inBook = async (page: Page, fx: number, fy = 0.4) => {
    const b = (await page.getByTestId("book-area").boundingBox())!;
    return { x: b.x + b.width * fx, y: b.y + b.height * fy };
  };

  /**
   * The centre of a word (4+ letters) on screen whose centre lies in the given horizontal band of
   * the book area (fractions of its width), in page coordinates, so a long press lands on text.
   */
  const wordIn = (page: Page, lo: number, hi: number) =>
    page.evaluate(
      ([lo, hi]) => {
        const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
        const doc = view?.renderer?.getContents()[0]?.doc;
        const frame = doc?.defaultView?.frameElement;
        const area = document.querySelector('[data-testid="book-area"]')!.getBoundingClientRect();
        if (!doc || !frame) return null;
        const f = frame.getBoundingClientRect();
        const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          for (const m of (n.textContent ?? "").matchAll(/[A-Za-z]{4,}/g)) {
            const r = doc.createRange();
            r.setStart(n, m.index);
            r.setEnd(n, m.index + m[0].length);
            const b = r.getBoundingClientRect();
            const x = f.left + b.left + b.width / 2;
            const y = f.top + b.top + b.height / 2;
            if (x < area.left + area.width * lo || x > area.left + area.width * hi) continue;
            if (y < area.top + area.height * 0.2 || y > area.bottom - area.height * 0.2) continue;
            return { x, y };
          }
        }
        return null;
      },
      [lo, hi] as const,
    );

  /** A real long press: Chromium selects the word under the finger, as a phone does. */
  async function longPress(page: Page, at: { x: number; y: number }) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.synthesizeTapGesture", { ...at, duration: 1000, tapCount: 1, gestureSourceType: "touch" });
    await cdp.detach();
  }

  /** Opens the phone reader on a text page, settled, with the bars shown. */
  async function openOnText(page: Page) {
    await openPhone(page);
    await onText(page);
    await expect.poll(() => offset(page)).toBeGreaterThan(95_000);
    await page.waitForTimeout(300);
    await expectBars(page, 1);
  }

  /** A swipe from `from` to `to` in a few steps, like a quick flick. */
  async function swipe(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
    for (let i = 1; i <= 6; i++) {
      const p = { x: from.x + ((to.x - from.x) * i) / 6, y: from.y + ((to.y - from.y) * i) / 6 };
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [p] });
      await page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  }

  test("a tap on the left 30 % goes back a screen, on the right 30 % forward; a swipe turns too", async ({ page }) => {
    await openOnText(page);
    const start = (await offset(page))!;
    await fingerTap(page, await inBook(page, 0.85));
    await expect.poll(() => offset(page)).toBeGreaterThan(start);
    const forward = (await offset(page))!;
    await page.waitForTimeout(300);
    await fingerTap(page, await inBook(page, 0.15));
    await expect.poll(() => offset(page)).toBeLessThan(forward);
    await page.waitForTimeout(300);
    // Right to left: forward. A swipe moves far more than 10 px, so it is not also a tap.
    const before = (await offset(page))!;
    await swipe(page, await inBook(page, 0.8), await inBook(page, 0.2));
    await expect.poll(() => offset(page)).toBeGreaterThan(before);
    const swiped = (await offset(page))!;
    await page.waitForTimeout(500);
    expect(await offset(page), "one screen, not a second turn from a tap").toBe(swiped);
    await expectBars(page, 1);
  });

  test("a middle tap hides both bars, a second shows them; turning taps leave them alone", async ({ page }) => {
    await openOnText(page);
    await fingerTap(page, await inBook(page, 0.5));
    await expectBars(page, 0);
    await fingerTap(page, await inBook(page, 0.85));
    await page.waitForTimeout(300);
    await expectBars(page, 0);
    await fingerTap(page, await inBook(page, 0.5));
    await expectBars(page, 1);
  });

  test("bars hidden: a tap on the top zone shows them, on the bottom zone doesn't; ✕ hides them", async ({ page }) => {
    await openOnText(page);
    await fingerTap(page, await inBook(page, 0.5));
    await expectBars(page, 0);
    await fingerTap(page, await centre(page.getByTestId("bar-zone-bottom")));
    await page.waitForTimeout(500);
    await expectBars(page, 0);
    await fingerTap(page, await centre(page.getByTestId("bar-zone-top")));
    await expectBars(page, 1);
    await button(page, "Hide bars").click();
    await expectBars(page, 0);
  });

  test("auto-hide is off on a phone: the bars stay up with no input, even unpinned", async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem("reader-settings-v1", JSON.stringify({ state: { sidebarPinned: false, sidebarOpen: false }, version: 0 })));
    await openOnText(page);
    await page.waitForTimeout(5000);
    await expectBars(page, 1);
  });

  test("with Progress open, a middle tap closes the panel and hides the bars", async ({ page }) => {
    await openOnText(page);
    const start = (await offset(page))!;
    await button(page, "Progress").click();
    await expect(panel(page)).toBeVisible();
    await fingerTap(page, await inBook(page, 0.5, 0.3));
    await expect(panel(page)).toHaveCount(0);
    await expectBars(page, 0);
    expect(await offset(page)).toBe(start);
  });

  test("a long-press selection highlights text and is not a tap (Review Focus 0)", async ({ page }) => {
    await openOnText(page);
    await button(page, "Instant Highlight").click();
    await expect(button(page, "Instant Highlight")).toHaveAttribute("aria-pressed", "true");
    const start = (await offset(page))!;
    // One word in each zone: back, the middle (bars), forward.
    for (const [zone, lo, hi] of [["left", 0.05, 0.28], ["middle", 0.35, 0.65], ["right", 0.72, 0.95]] as const) {
      const before = (await highlightOverlay(page)).length;
      const at = await wordIn(page, lo, hi);
      expect(at, `a word in the ${zone} zone`).not.toBeNull();
      await longPress(page, at!);
      await expect.poll(async () => (await highlightOverlay(page)).length, `highlight in the ${zone} zone`).toBe(before + 1);
      await page.waitForTimeout(400);
      expect(await offset(page), `no turn from the ${zone} zone`).toBe(start);
      await expectBars(page, 1);
    }
  });

  test("a tap on a highlight or a link is not a tap", async ({ page }) => {
    await openOnText(page);
    await button(page, "Instant Highlight").click();
    const at = (await wordIn(page, 0.72, 0.95))!;
    await longPress(page, at);
    await expect.poll(async () => (await highlightOverlay(page)).length).toBe(1);
    await page.waitForTimeout(400);
    const start = (await offset(page))!;
    // The same word, now highlighted: a short tap on it turns no page.
    await fingerTap(page, at);
    await page.waitForTimeout(500);
    expect(await offset(page)).toBe(start);
    await expectBars(page, 1);

    // The book's first text page has the Gutenberg header's link to www.gutenberg.org.
    await readerGoTo(page, { charOffset: 1 });
    const link = await page.evaluate(() => {
      const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
      const doc = view?.renderer?.getContents()[0]?.doc;
      const frame = doc?.defaultView?.frameElement;
      const area = document.querySelector('[data-testid="book-area"]')!.getBoundingClientRect();
      if (!doc || !frame) return null;
      const f = frame.getBoundingClientRect();
      for (const a of doc.querySelectorAll("a[href]")) {
        const b = a.getBoundingClientRect();
        const x = f.left + b.left + b.width / 2;
        const y = f.top + b.top + b.height / 2;
        if (x > area.left && x < area.right && y > area.top && y < area.bottom) return { x, y, fx: (x - area.left) / area.width };
      }
      return null;
    });
    expect(link, "a link on screen").not.toBeNull();
    await page.waitForTimeout(300);
    const onLink = (await offset(page))!;
    await fingerTap(page, link!);
    await page.waitForTimeout(500);
    expect(await offset(page), `link at ${link!.fx.toFixed(2)} of the width`).toBe(onLink);
    await expectBars(page, 1);
  });
});

test("desktop: a click in the book changes nothing (#22 is phone only)", async ({ page }) => {
  await page.setViewportSize({ width: 1260, height: 766 });
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible(); // hydrated: the input works
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await page.getByTestId("book-card").first().click();
  await expect(page.getByTestId("page-count")).toHaveText(ANY_COUNT, { timeout: 15_000 });
  await onText(page);
  await page.waitForTimeout(300);
  const start = (await offset(page))!;
  const b = (await page.getByTestId("book-area").boundingBox())!;
  for (const fx of [0.1, 0.5, 0.9]) {
    await page.mouse.click(b.x + b.width * fx, b.y + b.height * 0.4);
    await page.waitForTimeout(300);
    expect(await offset(page), `click at ${fx}`).toBe(start);
    await expect(page.getByTestId("top-bar")).toBeVisible();
    expect(await shownOpacity(page.getByTestId("top-bar"))).toBe(1);
  }
});
