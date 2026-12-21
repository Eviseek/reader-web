import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { resolveColors, textContrast } from "./contrast";
import { bottomBar, chapterLabel, currentPage, pageCount } from "./footer";
import { ANY_COUNT, TRUTH_PAGE } from "./fixture-facts";

const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);
const shot = (name: string) => path.resolve(__dirname, "__screenshots__", name);
const sidebar = (page: Page) => page.getByTestId("sidebar");

/** Imports a fixture into an empty library and opens it. */
async function openFixture(page: Page, name: string, count: RegExp) {
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture(name));
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await expect(pageCount(page)).toHaveText(count, { timeout: 15_000 });
}
const openPride = (page: Page) => openFixture(page, "pride-and-prejudice.epub", ANY_COUNT);

/** foliate's paginator attribute: how many columns (pages) the book is laid out in. */
const columnCount = (page: Page) =>
  page.evaluate(
    () => (document.querySelector("foliate-view") as (Element & { renderer?: Element }) | null)?.renderer?.getAttribute("max-column-count") ?? null,
  );

/** The bottom bar text once it has stopped changing. */
async function settledFooter(page: Page): Promise<string> {
  let settled = "";
  await expect(async () => {
    const a = await bottomBar(page).textContent();
    await page.waitForTimeout(300);
    const b = await bottomBar(page).textContent();
    expect(b).toBe(a);
    settled = b ?? "";
  }).toPass({ timeout: 10_000 });
  return settled;
}

/** The chapter-list entry whose label contains `text`. */
const chapter = (page: Page, text: string | RegExp) => page.getByTestId("toc-entry").filter({ hasText: text });

test("the sidebar is open by default and shows the book", async ({ page }) => {
  await openPride(page);
  await expect(sidebar(page)).toBeVisible();
  await expect(sidebar(page).getByText("Pride and Prejudice")).toBeVisible();
  await expect(sidebar(page).getByText("Jane Austen")).toBeVisible();
  await expect(sidebar(page).getByRole("button", { name: "Search" })).toBeVisible();
  await expect(sidebar(page).getByRole("button", { name: "Pin sidebar" })).toHaveAttribute("aria-pressed", "true");
});

test("the info button opens a dialog with the book details", async ({ page }) => {
  await openPride(page);
  await sidebar(page).getByRole("button", { name: "Book info" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Language");
  await expect(dialog).toContainText("File size");
  await expect(dialog).toContainText("595 KB");
  await expect(dialog).toContainText("Jane Austen");
  await expect(dialog).toHaveCSS("opacity", "1"); // past the fade-in animation
  await page.screenshot({ path: shot("sidebar-info.png") });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

/**
 * One-page layout. In two-page mode the footer follows the first visible char, so after a jump to a
 * chapter it can still show the previous one; these tests wait for the chapter name in the footer.
 */
const onePageLayout = (page: Page) =>
  page.addInitScript(() => {
    if (!localStorage.getItem("reader-settings-v1"))
      localStorage.setItem("reader-settings-v1", JSON.stringify({ state: { pages: 1 }, version: 0 }));
  });

test("the chapter list shows pages and a Current position row that follows jumps", async ({ page }) => {
  await onePageLayout(page);
  await openPride(page);
  const first = chapter(page, "Chapter I.");
  await expect(first).toBeVisible();
  // Page numbers are right-aligned numerals: "Chapter I." is on virtual page 15.
  await expect(first.getByTestId("toc-page")).toHaveText(String(TRUTH_PAGE));
  await expect(page.getByTestId("current-position")).toBeVisible();

  await chapter(page, "CHAPTER III").click();
  await expect(chapterLabel(page)).toContainText("CHAPTER III", { timeout: 15_000 });
  // "Current position" sits right after the chapter we are in.
  const rows = page.getByTestId("chapter-list").locator("li");
  const entryIndex = await rows.evaluateAll((els) =>
    els.findIndex((el) => el.getAttribute("data-testid") === "toc-entry" && /CHAPTER III/.test(el.textContent ?? "")),
  );
  expect(entryIndex).toBeGreaterThanOrEqual(0);
  await expect(rows.nth(entryIndex + 1)).toHaveAttribute("data-testid", "current-position");
  await page.screenshot({ path: shot("sidebar-chapters.png") });
});

test("reopening the sidebar centres the Current position row, even deep in the list", async ({ page }) => {
  await openPride(page);
  await page.getByTestId("toc-entry").last().click();
  await expect(page.getByTestId("current-position")).toBeVisible();
  await sidebar(page).getByRole("button", { name: "Hide sidebar" }).click();
  await expect(sidebar(page)).toBeHidden();
  await page.getByRole("button", { name: "Toggle sidebar" }).click();
  const row = page.getByTestId("current-position");
  await expect(row).toBeVisible();
  await expect(async () => {
    const r = await row.boundingBox();
    const v = await sidebar(page).getByRole("tabpanel").boundingBox();
    expect(r && v && r.y >= v.y && r.y + r.height <= v.y + v.height).toBe(true);
  }).toPass({ timeout: 5000 });
});

/** Is the Current position row fully inside the chapter list's scroll viewport? */
const rowInView = (page: Page) =>
  page.evaluate(() => {
    const row = document.querySelector("[data-testid=current-position]")?.getBoundingClientRect();
    const view = document.querySelector("[data-testid=sidebar] [role=tabpanel]")?.getBoundingClientRect();
    return !!row && !!view && row.top >= view.top && row.bottom <= view.bottom;
  });
const listScroll = (page: Page) => sidebar(page).getByRole("tabpanel").evaluate((el) => el.scrollTop);

test("turning a page within a chapter doesn't pull the list back to the current row", async ({ page }) => {
  await onePageLayout(page);
  await openPride(page);
  await chapter(page, "CHAPTER III").click();
  await expect(chapterLabel(page)).toContainText("CHAPTER III", { timeout: 15_000 });
  // Scroll the list to the bottom, so the Current position row (near the top) is out of view.
  const panel = sidebar(page).getByRole("tabpanel");
  await panel.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect.poll(() => rowInView(page)).toBe(false);
  const scrolled = await listScroll(page);
  expect(scrolled).toBeGreaterThan(0);

  const before = await settledFooter(page);
  // Turn pages until the page number changes (one screen can be less than a virtual page).
  await expect(async () => {
    await page.keyboard.press("ArrowRight");
    expect(await bottomBar(page).textContent()).not.toBe(before);
  }).toPass({ intervals: [300], timeout: 15_000 });
  await expect(chapterLabel(page)).toContainText("CHAPTER III"); // same chapter
  // Give an (unwanted) scroll a chance to happen, then check nothing moved.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await listScroll(page)).toBe(scrolled);
  expect(await rowInView(page)).toBe(false);
});

test("when the chapter changes and its row is out of view, the list scrolls it into view", async ({ page }) => {
  // One page: in two, the spread after the jump can start in chapter III (see onePageLayout).
  await onePageLayout(page);
  await openPride(page);
  await chapter(page, "CHAPTER IV.").click();
  await expect(chapterLabel(page)).toContainText("CHAPTER IV.", { timeout: 15_000 });
  const panel = sidebar(page).getByRole("tabpanel");
  await panel.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect.poll(() => rowInView(page)).toBe(false);
  // Go back into chapter III: the current TOC index changes.
  await expect(async () => {
    await page.keyboard.press("ArrowLeft");
    await expect(chapterLabel(page)).toContainText("CHAPTER III", { timeout: 500 });
  }).toPass({ intervals: [300], timeout: 15_000 });
  await expect.poll(() => rowInView(page)).toBe(true);
});

test("Escape closes an overlay sidebar", async ({ page }) => {
  await openPride(page);
  await sidebar(page).getByRole("button", { name: "Pin sidebar" }).click();
  await expect(sidebar(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sidebar(page)).toBeHidden();
});

test.describe("slide (#18)", () => {
  /** Past the 3000 ms auto-hide delay plus the 200 ms slide (as in reader.spec's auto-hide). */
  const HIDE_WAIT = 3500;
  const MIDDLE = { x: 800, y: 360 };
  const pinButton = (page: Page) => sidebar(page).getByRole("button", { name: "Pin sidebar" });
  const barLayer = (page: Page, edge: "top" | "bottom") => page.getByTestId(`bar-layer-${edge}`);
  const css = (loc: ReturnType<typeof sidebar>, prop: string) =>
    loc.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

  /** Opens the book and unpins the sidebar: an overlay sidebar, with the mouse still on the pin button. */
  async function openOverlay(page: Page) {
    await openPride(page);
    await pinButton(page).click();
    await expect(pinButton(page)).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("sidebar-backdrop")).toBeVisible();
  }

  test("bars slide out", async ({ page }) => {
    await openOverlay(page);
    await page.mouse.move(MIDDLE.x, MIDDLE.y);
    const zones = { top: (await page.getByTestId("bar-zone-top").boundingBox())!, bottom: (await page.getByTestId("bar-zone-bottom").boundingBox())! };
    await page.waitForTimeout(HIDE_WAIT);
    // Chromium reports the computed `translate` of -translate-y-full as "0px -100%", so check where
    // the layer ended up: moved by its whole 48 px height, out of its zone (up for top, down for bottom).
    for (const edge of ["top", "bottom"] as const) {
      const layer = barLayer(page, edge);
      const box = (await layer.boundingBox())!;
      const zone = zones[edge];
      expect(box.height).toBe(48);
      expect(box.y - zone.y, edge).toBe(edge === "top" ? -48 : 48);
      expect(await css(layer, "transition-property")).toContain("translate");
      expect(await css(layer, "transition-duration")).toContain("0.2s");
    }
  });

  test("overlay sidebar slides out and unmounts", async ({ page }) => {
    await openOverlay(page);
    // One round trip: click, then read after a microtask. A separate read could land after the 200 ms slide.
    const inert = await page.evaluate(async () => {
      document.querySelector<HTMLButtonElement>('[data-testid=sidebar] button[aria-label="Hide sidebar"]')!.click();
      await Promise.resolve();
      return document.querySelector('[data-testid=sidebar]')?.hasAttribute("inert");
    });
    expect(inert, "inert at once, while it slides away").toBe(true);
    await expect(sidebar(page)).toHaveCount(0, { timeout: 1000 });
  });

  test("reopen during exit", async ({ page }) => {
    await openOverlay(page);
    // Close, then reopen 30 ms later, while the panel is still sliding out.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          document.querySelector<HTMLButtonElement>('[data-testid=sidebar] button[aria-label="Hide sidebar"]')!.click();
          setTimeout(() => {
            document.querySelector<HTMLButtonElement>('button[aria-label="Toggle sidebar"]')!.click();
            resolve();
          }, 30);
        }),
    );
    await page.waitForTimeout(500);
    await expect(sidebar(page)).toBeAttached();
    await expect(sidebar(page)).toBeVisible();
    await expect(sidebar(page)).not.toHaveAttribute("inert");
    // Visible to the eye too: fully opaque and back in place, not parked off-screen.
    expect(await css(sidebar(page), "opacity")).toBe("1");
    expect((await sidebar(page).boundingBox())!.x).toBe(0);
  });

  test("bar tint fades out with the backdrop", async ({ page }) => {
    await openOverlay(page);
    // Same frame as the click: the tint and the backdrop both still exist.
    const during = await page.evaluate(async () => {
      document.querySelector<HTMLButtonElement>('[data-testid=sidebar] button[aria-label="Hide sidebar"]')!.click();
      await Promise.resolve();
      return {
        tints: document.querySelectorAll("[data-testid=bar-zone-tint]").length,
        backdrop: document.querySelectorAll("[data-testid=sidebar-backdrop]").length,
      };
    });
    expect(during, "tint and backdrop still mounted while they fade").toEqual({ tints: 2, backdrop: 1 });
    await page.waitForTimeout(300);
    await expect(page.getByTestId("bar-zone-tint")).toHaveCount(0);
    await expect(page.getByTestId("sidebar-backdrop")).toHaveCount(0);
  });

  test("closing then reopening within 100 ms brings the bar tint back to full", async ({ page }) => {
    await openOverlay(page);
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          document.querySelector<HTMLButtonElement>('[data-testid=sidebar] button[aria-label="Hide sidebar"]')!.click();
          setTimeout(() => {
            document.querySelector<HTMLButtonElement>('button[aria-label="Toggle sidebar"]')!.click();
            resolve();
          }, 100);
        }),
    );
    await page.waitForTimeout(300);
    const tints = page.getByTestId("bar-zone-tint");
    await expect(tints).toHaveCount(2);
    for (const i of [0, 1]) expect(await css(tints.nth(i), "opacity")).toBe("1");
  });

  test("focus leaves a closing sidebar", async ({ page }) => {
    await openOverlay(page);
    await page.keyboard.press("Tab"); // from the clicked pin button to the next control in the panel
    expect(await sidebar(page).evaluate((el) => el.contains(document.activeElement) && document.activeElement !== el)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("book-area")).toBeFocused();
    const from = await currentPage(page);
    await expect(async () => {
      await page.keyboard.press("Space");
      expect(await currentPage(page)).toBeGreaterThan(from);
    }).toPass({ intervals: [250], timeout: 15_000 });
  });

  test("reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openOverlay(page);
    // Tailwind's transition-none clears transition-property only, so no transition runs at all.
    expect(await css(barLayer(page, "top"), "transition-property")).toBe("none");
    expect(await css(sidebar(page), "transition-property")).toBe("none");
    const gone = await page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          document.querySelector<HTMLButtonElement>('[data-testid=sidebar] button[aria-label="Hide sidebar"]')!.click();
          requestAnimationFrame(() => resolve(!document.querySelector("[data-testid=sidebar]")));
        }),
    );
    expect(gone).toBe(true);
  });

  for (const how of ["Enter on Hide sidebar", "Escape"] as const) {
    test(`reduced motion: closing with ${how} puts focus on the book`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1260, height: 766 });
      await openOverlay(page);
      if (how === "Escape") {
        await page.keyboard.press("Tab");
      } else {
        await page.getByRole("button", { name: "Hide sidebar" }).focus();
      }
      expect(await sidebar(page).evaluate((el) => el.contains(document.activeElement) && document.activeElement !== el)).toBe(true);
      await page.keyboard.press(how === "Escape" ? "Escape" : "Enter");
      await expect(sidebar(page)).toHaveCount(0);
      console.log("activeElement after close:", await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)));
      await expect(page.getByTestId("book-area")).toBeFocused();
      const from = await currentPage(page);
      await expect(async () => {
        await page.keyboard.press("Space");
        expect(await currentPage(page)).toBeGreaterThan(from);
      }).toPass({ intervals: [250], timeout: 15_000 });
    });
  }
});

test("unpinned, the sidebar overlays the page and closes after a jump", async ({ page }) => {
  await openPride(page);
  // In a two-page spread the chapter heading can sit on the right page, and the footer
  // follows the first visible character (the previous chapter's tail). Use one page.
  await page.getByRole("button", { name: "1 page", exact: true }).click();
  await expect.poll(() => columnCount(page)).toBe("1");
  await sidebar(page).getByRole("button", { name: "Pin sidebar" }).click();
  await expect(sidebar(page).getByRole("button", { name: "Pin sidebar" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("sidebar-backdrop")).toBeVisible();
  await chapter(page, "CHAPTER III").click();
  await expect(sidebar(page)).toBeHidden();
  await expect(chapterLabel(page)).toContainText("CHAPTER III", { timeout: 15_000 });
  // ☰ brings it back.
  await page.getByRole("button", { name: "Toggle sidebar" }).click();
  await expect(sidebar(page)).toBeVisible();
});

test("hiding the sidebar is remembered after a reload", async ({ page }) => {
  await openPride(page);
  await sidebar(page).getByRole("button", { name: "Hide sidebar" }).click();
  await expect(sidebar(page)).toBeHidden();
  await page.reload();
  await expect(pageCount(page)).toHaveText(ANY_COUNT, { timeout: 15_000 });
  await expect(sidebar(page)).toBeHidden();
});

test("opening and closing the pinned sidebar resizes the text area (two-page rule follows)", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await openPride(page);
  const area = page.getByTestId("book-area");
  // 1100 - 280 sidebar - 2 gutters (~112) = ~708 px: below 900, so one page.
  await expect.poll(async () => (await area.boundingBox())?.width).toBeLessThan(900);
  await expect.poll(() => columnCount(page)).toBe("1");
  await sidebar(page).getByRole("button", { name: "Hide sidebar" }).click();
  await expect.poll(async () => (await area.boundingBox())?.width).toBeGreaterThanOrEqual(900);
  await expect.poll(() => columnCount(page)).toBe("2");
});

// Below 768 px the phone layout has no sidebar: ☰ "Contents" opens a full-page view instead
// (#20, mobile.spec.ts). These replace the old narrow overlay-sidebar tests.
test("below 768 px there is no sidebar even if saved as open, and the saved value is kept", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 800 });
  await page.addInitScript(() =>
    localStorage.setItem("reader-settings-v1", JSON.stringify({ state: { sidebarOpen: true }, version: 0 })),
  );
  await openPride(page);
  await expect(sidebar(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Toggle sidebar" })).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("reader-settings-v1") ?? "{}").state.sidebarOpen);
  expect(saved).toBe(true);
  // Wider again, the saved open sidebar is back.
  await page.setViewportSize({ width: 1100, height: 800 });
  await expect(sidebar(page)).toBeVisible();
});

test("below 768 px Contents replaces the overlay sidebar: a full-page view, no backdrop", async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 });
  await openPride(page);
  await page.getByRole("button", { name: "Contents", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Contents" })).toBeVisible();
  await expect(page.getByTestId("sidebar-backdrop")).toHaveCount(0);
  await expect(sidebar(page)).toHaveCount(0);
});

test("the Highlights and Bookmarks tabs show quiet placeholders", async ({ page }) => {
  await openPride(page);
  await sidebar(page).getByRole("tab", { name: "Highlights" }).click();
  await expect(sidebar(page)).toContainText("No highlights yet");
  await sidebar(page).getByRole("tab", { name: "Bookmarks" }).click();
  await expect(sidebar(page)).toContainText("No bookmarks yet");
  await sidebar(page).getByRole("tab", { name: "Chapters" }).click();
  await expect(chapter(page, "Chapter I.")).toBeVisible();
});

test("a book without metadata falls back to Opening / Section 2", async ({ page }) => {
  await openFixture(page, "no-meta.epub", /^1\/\d+$/);
  const entries = page.getByTestId("toc-entry");
  await expect(entries).toHaveText([/Opening/, /Section 2/]);
  await expect(sidebar(page)).toContainText("Unknown author");
});

test("screenshot: chapters in dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openPride(page);
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(chapter(page, "Chapter I.")).toBeVisible();
  await page.screenshot({ path: shot("sidebar-chapters-dark.png") });
});

// "Go back" pill (#6). One page, so the footer follows the chapter we jump to.
const pill = (page: Page) => page.getByTestId("go-back-pill");

/** Reads a page past the "Chapter I." page by jumping to chapter I first; returns the page shown once it settles. */
async function readingPastChapterI(page: Page): Promise<number> {
  await onePageLayout(page);
  await openPride(page);
  await chapter(page, "Chapter I.").click();
  await expect(chapterLabel(page)).toContainText("Chapter I.", { timeout: 15_000 });
  await page.keyboard.press("Space");
  await expect.poll(() => currentPage(page)).toBeGreaterThan(TRUTH_PAGE);
  await settledFooter(page);
  await pill(page).getByRole("button", { name: "Dismiss" }).click();
  await expect(pill(page)).toBeHidden();
  return currentPage(page);
}

test("go back returns to the reading place", async ({ page }) => {
  const start = await readingPastChapterI(page);
  await chapter(page, "CHAPTER III").click();
  await expect(pill(page)).toBeVisible();
  await expect(chapterLabel(page)).toContainText("CHAPTER III", { timeout: 15_000 });
  await pill(page).getByRole("button", { name: "Go back" }).click();
  await expect.poll(() => currentPage(page)).toBe(start);
  await expect(pill(page)).toBeHidden();
});

test("two jumps go back to the first place", async ({ page }) => {
  const start = await readingPastChapterI(page);
  await chapter(page, "CHAPTER III").click();
  await expect(pill(page)).toBeVisible();
  await expect(chapterLabel(page)).toContainText("CHAPTER III", { timeout: 15_000 });
  await chapter(page, "Chapter I.").click();
  await expect(chapterLabel(page)).toContainText("Chapter I.", { timeout: 15_000 });
  await pill(page).getByRole("button", { name: "Go back" }).click();
  await expect.poll(() => currentPage(page)).toBe(start);
  await expect(pill(page)).toBeHidden();
});

test("pill disappears after 5 s and on the dismiss button", async ({ page }) => {
  await onePageLayout(page);
  await openPride(page);
  await chapter(page, "CHAPTER III").click();
  await expect(pill(page)).toBeVisible();
  await page.waitForTimeout(3500);
  await expect(pill(page)).toBeVisible(); // ~4 s in: a 1 s timer would already be gone
  await expect(pill(page)).toBeHidden({ timeout: 2500 });
  await chapter(page, "Chapter I.").click();
  await expect(pill(page)).toBeVisible();
  await pill(page).getByRole("button", { name: "Dismiss" }).click();
  await expect(pill(page)).toBeHidden();
});

test("dismissing the pill from the keyboard leaves focus on the book, not on <body>", async ({ page }) => {
  await readingPastChapterI(page);
  await chapter(page, "CHAPTER III").click();
  await expect(pill(page)).toBeVisible();
  await pill(page).getByRole("button", { name: "Dismiss" }).focus();
  await page.keyboard.press("Enter");
  await expect(pill(page)).toBeHidden();
  await expect(page.getByTestId("book-area")).toBeFocused();
});

test("a slider jump also offers Go back", async ({ page }) => {
  const start = await readingPastChapterI(page);
  const box = (await page.getByTestId("page-slider").boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);
  await expect(pill(page)).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => currentPage(page)).toBeGreaterThan(start + 100);
  await pill(page).getByRole("button", { name: "Go back" }).click();
  await expect.poll(() => currentPage(page)).toBe(start);
  await expect(pill(page)).toBeHidden();
});

test("Go back does not offer another Go back", async ({ page }) => {
  await readingPastChapterI(page);
  await chapter(page, "CHAPTER III").click();
  await pill(page).getByRole("button", { name: "Go back" }).click();
  await expect(pill(page)).toBeHidden();
  await page.waitForTimeout(500);
  await expect(pill(page)).toBeHidden();
});

test("Space after a sidebar jump turns the page", async ({ page }) => {
  await onePageLayout(page);
  await openPride(page);
  await chapter(page, "CHAPTER III").click();
  await expect(chapterLabel(page)).toContainText("CHAPTER III", { timeout: 15_000 });
  await settledFooter(page);
  const before = await currentPage(page);
  await page.keyboard.press("Space");
  await expect.poll(() => currentPage(page)).toBeGreaterThanOrEqual(before + 1);
});

test("screenshot: go back pill", async ({ page }) => {
  await onePageLayout(page);
  await openPride(page);
  await chapter(page, "CHAPTER III").click();
  await expect(pill(page)).toBeVisible();
  await page.screenshot({ path: shot("ui-07-go-back.png") });
});

for (const theme of ["light", "dark"] as const) {
  test(`Go back pill stands out from the page (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.setViewportSize({ width: 1260, height: 766 });
    await onePageLayout(page);
    await openPride(page);
    await chapter(page, "CHAPTER III").click();
    await expect(pill(page)).toBeVisible();
    // `main` itself is transparent: the page surface is the `--reading` colour behind it. Resolve
    // both through a canvas so oklch and hex compare as the sRGB the user sees.
    const { own: pillRgb, reading: pageRgb } = await resolveColors(pill(page));
    expect(pillRgb).not.toEqual(pageRgb);
    expect(await textContrast(pill(page), "own")).toBeGreaterThanOrEqual(4.5);
    // Look at it next to the light one.
    if (theme === "dark") await page.screenshot({ path: shot("ui-21-pill-dark.png") });
  });
}
