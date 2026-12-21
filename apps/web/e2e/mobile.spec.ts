import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { ANY_COUNT } from "./fixture-facts";
import { readerGoTo } from "./reader-hook";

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

/** Contrast ratio of the element's text colour against `--reading` (WCAG 2 formula). */
const contrastOnReading = (loc: Locator) =>
  loc.evaluate((el) => {
    // A canvas resolves any CSS colour (oklch included) to sRGB bytes.
    const ctx = new OffscreenCanvas(1, 1).getContext("2d")!;
    const rgb = (css: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    const lum = (c: number[]) => {
      const [r, g, b] = c.map((v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const fg = lum(rgb(getComputedStyle(el).color));
    const bg = lum(rgb(getComputedStyle(document.documentElement).getPropertyValue("--reading").trim()));
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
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
      expect(await contrastOnReading(loc)).toBeGreaterThanOrEqual(4.5);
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
