import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { PAGE_SIZE } from "@reader/shared";
import { bottomBar, chapterLabel, currentPage, pageCount } from "./footer";
import { ANY_COUNT, TOTAL_PAGES, TRUTH_OFFSET, TRUTH_PAGE } from "./fixture-facts";
import { extremes } from "./pixels";
import { readerGoTo } from "./reader-hook";

// Facts about the fixture (see e2e/fixture-facts.ts): 733,276 visible chars → 367 virtual pages.
const TOTAL = TOTAL_PAGES;
const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);

/** Imports Pride and Prejudice into an empty library and opens it. */
async function openBook(page: Page) {
  // These tests are about the full-width reading area; sidebar.spec.ts covers the sidebar.
  await page.addInitScript(() => {
    if (!localStorage.getItem("reader-settings-v1"))
      localStorage.setItem("reader-settings-v1", JSON.stringify({ state: { sidebarOpen: false }, version: 0 }));
  });
  await page.goto("/");
  // Wait for the library to hydrate and load, or the file input has no handler yet.
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await expect(pageCount(page)).toHaveText(new RegExp(`^\\d+/${TOTAL}$`), { timeout: 15_000 });
}

/**
 * Presses → until the footer shows a page past `page`. The first turns go through the
 * cover and the start of the front matter, and foliate ignores a turn while the previous
 * one is still settling (~100 ms), so a fixed press count would be timing-dependent.
 */
async function turnPast(page: Page, past: number) {
  await expect(async () => {
    await page.keyboard.press("ArrowRight");
    expect(await currentPage(page)).toBeGreaterThan(past);
  }).toPass({ intervals: [250], timeout: 15_000 });
}

/** The bottom bar text once it has stopped changing (it can lag a page turn by a render). */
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

/** Virtual page of the reading position saved in IndexedDB (database "reader"), or null. */
const savedPage = (page: Page) =>
  page.evaluate(
    (pageSize) =>
      new Promise<number | null>((resolve, reject) => {
        const open = indexedDB.open("reader");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction("progress").objectStore("progress").getAll();
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            db.close();
            const p = req.result[0] as { charOffset: number } | undefined;
            resolve(p ? Math.floor(p.charOffset / pageSize) + 1 : null);
          };
        };
      }),
    PAGE_SIZE,
  );

/** Computed font size (px) of the book iframe's body. */
const bookFontSize = (page: Page) =>
  page.evaluate(() => {
    const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
    const doc = view?.renderer?.getContents()[0]?.doc;
    return doc ? parseFloat(getComputedStyle(doc.body).fontSize) : 0;
  });

/** foliate's paginator attribute: how many columns (pages) the book is laid out in. */
const columnCount = (page: Page) =>
  page.evaluate(() => {
    const view = document.querySelector("foliate-view") as (Element & { renderer?: Element }) | null;
    return view?.renderer?.getAttribute("max-column-count") ?? null;
  });

test("the page responds to arrows and the footer counts virtual pages", async ({ page }) => {
  await openBook(page);
  await expect(pageCount(page)).toHaveText(`1/${TOTAL}`);

  await turnPast(page, 3);
  const after = await currentPage(page);

  // One screen can hold less than a 1,500-char virtual page, so a single ← may stay on the
  // same virtual page (accepted in the spec). Keep pressing until it goes down.
  await expect(async () => {
    await page.keyboard.press("ArrowLeft");
    expect(await currentPage(page)).toBeLessThan(after);
  }).toPass({ intervals: [250], timeout: 15_000 });

  // Keys still turn pages after clicking into the book (focus is then inside its iframe).
  await page.getByTestId("book-area").click();
  await turnPast(page, after);
});

test("bottom bar", async ({ page }) => {
  await openBook(page);
  await expect(pageCount(page)).toHaveText(new RegExp(`^\\d+/${TOTAL}$`));
  await turnPast(page, TRUTH_PAGE);
  await expect(chapterLabel(page)).toBeVisible();

  // ‹ › turn pages. As with keys, foliate drops a turn while the last one settles, and one
  // screen can hold less than a virtual page, so click until the count moves.
  const clickUntil = async (name: "Next page" | "Previous page") => {
    const from = await currentPage(page);
    await expect(async () => {
      await page.getByRole("button", { name }).click();
      const now = await currentPage(page);
      if (name === "Next page") expect(now).toBeGreaterThan(from);
      else expect(now).toBeLessThan(from);
    }).toPass({ intervals: [250], timeout: 15_000 });
  };
  await clickUntil("Next page");
  await clickUntil("Previous page");

  // The slider jumps by virtual page.
  const slider = page.getByRole("slider", { name: "Page" });
  await slider.focus();
  await page.keyboard.press("End");
  await expect(pageCount(page)).toHaveText(`${TOTAL}/${TOTAL}`, { timeout: 15_000 });

  // One ← on the slider is one virtual page back: the slider handled it, not the page-turn
  // handler (a screen-page turn would not land exactly one virtual page back).
  await slider.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(pageCount(page)).toHaveText(`${TOTAL - 1}/${TOTAL}`, { timeout: 15_000 });
  await page.waitForTimeout(500);
  await expect(pageCount(page)).toHaveText(`${TOTAL - 1}/${TOTAL}`);

  // Keyboard steps keep focus on the slider, so they can be repeated.
  await expect(slider).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(pageCount(page)).toHaveText(`${TOTAL - 3}/${TOTAL}`, { timeout: 15_000 });
  await page.waitForTimeout(500);
  await expect(pageCount(page)).toHaveText(`${TOTAL - 3}/${TOTAL}`);
  await expect(slider).toBeFocused();

  // A pointer commit (click on the track) moves focus to the book, so Space turns the page.
  const box = (await page.getByTestId("page-slider").boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(slider).not.toBeFocused({ timeout: 15_000 });
  await expect(page.getByTestId("book-area")).toBeFocused();
  await page.waitForTimeout(500);
  const jumped = await currentPage(page);
  // After a jump the screen starts on the spread that holds the target, which can begin a page
  // or two before it. So the first Space may only reach the target page in the count. The count
  // alone can't tell a swallowed press from that, so check the paginator itself: ONE press must
  // move it forward one screen.
  const screenIndex = () =>
    page.evaluate(() => (document.querySelector("foliate-view") as unknown as { renderer: { page: number } }).renderer.page);
  const screenBefore = await screenIndex();
  await page.keyboard.press("Space");
  await expect.poll(screenIndex, { timeout: 15_000 }).toBe(screenBefore + 1);
  // Then the count passes the jump within a few more presses (each waits for the turn to settle).
  await expect(async () => {
    await page.keyboard.press("Space");
    expect(await currentPage(page)).toBeGreaterThan(jumped);
  }).toPass({ intervals: [250], timeout: 15_000 });

  // Back at the end for the screenshot.
  await slider.focus();
  await page.keyboard.press("End");
  await expect(pageCount(page)).toHaveText(`${TOTAL}/${TOTAL}`, { timeout: 15_000 });
  await page.keyboard.press("ArrowLeft");
  await expect(pageCount(page)).toHaveText(`${TOTAL - 1}/${TOTAL}`, { timeout: 15_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.resolve(__dirname, "__screenshots__", "ui-04-bottom-bar.png") });
});

test("a mouse click on ‹ hands focus to the book, so Space turns forward; Enter on a focused ‹ keeps focus", async ({ page }) => {
  await openBook(page);
  await turnPast(page, TRUTH_PAGE);
  const prevButton = bottomBar(page).getByRole("button", { name: "Previous page" });
  const before = await currentPage(page);
  await expect(async () => {
    await prevButton.click();
    expect(await currentPage(page)).toBeLessThan(before);
  }).toPass({ intervals: [250], timeout: 15_000 });
  await page.mouse.move(640, 360);
  await expect(page.getByTestId("book-area")).toBeFocused();
  const after = await currentPage(page);
  // Space would press a focused ‹ again (and go back); on the book it turns forward.
  await expect(async () => {
    await page.keyboard.press("Space");
    expect(await currentPage(page)).toBeGreaterThan(after);
  }).toPass({ intervals: [250], timeout: 15_000 });

  // Keyboard activation keeps focus on the button, so it can be pressed again.
  await prevButton.focus();
  await page.keyboard.press("Enter");
  await expect(prevButton).toBeFocused();
});

test("bottom bar: the slider's target page is dropped once the reader moves", async ({ page }) => {
  // Two pages: a spread holds ~3 virtual pages, so the jump to the last page lands on a spread
  // that starts earlier. The bar shows the slider's target only until the reader moves.
  await openBook(page);
  await expect.poll(() => columnCount(page)).toBe("2");
  const slider = page.getByRole("slider", { name: "Page" });
  await slider.focus();
  await page.keyboard.press("End");
  await expect(pageCount(page)).toHaveText(`${TOTAL}/${TOTAL}`, { timeout: 15_000 });
  // The reader's own position (saved 500 ms later) is earlier than the target.
  await expect.poll(() => savedPage(page), { timeout: 10_000 }).toBeLessThan(TOTAL);
  const landed = (await savedPage(page))!;

  // Move away with the keys (focus in the book), then come back to the very same spread with a
  // non-slider jump (as the sidebar or a bookmark would). Key turns can't be used to come back:
  // they land on their own spread grid, not on the slider jump's spread.
  await page.getByTestId("book-area").focus();
  await expect(async () => {
    await page.keyboard.press("ArrowLeft");
    expect(await currentPage(page)).toBeLessThan(landed);
  }).toPass({ intervals: [500], timeout: 15_000 });
  await readerGoTo(page, { charOffset: (TOTAL - 1) * PAGE_SIZE });

  // Same spread as the slider jump, but reached another way: the count is the reader's position.
  await expect(pageCount(page)).toHaveText(`${landed}/${TOTAL}`, { timeout: 15_000 });
  await page.waitForTimeout(500);
  await expect(pageCount(page)).toHaveText(`${landed}/${TOTAL}`);
  await expect.poll(() => savedPage(page), { timeout: 10_000 }).toBe(landed);
});

test("all page keys turn pages", async ({ page }) => {
  await openBook(page);
  // #1: no side arrows over the page; "Previous/Next page" live in the bottom bar only.
  await expect(page.getByRole("button", { name: "Next page" })).toHaveCount(1);
  await expect(bottomBar(page).getByRole("button", { name: "Next page" })).toBeVisible();
  await turnPast(page, TRUTH_PAGE);

  /** Presses `key` until the footer page is above/below where it was. */
  const turnWith = async (key: string, dir: "up" | "down") => {
    const from = await currentPage(page);
    await expect(async () => {
      await page.keyboard.press(key);
      const now = await currentPage(page);
      if (dir === "up") expect(now).toBeGreaterThan(from);
      else expect(now).toBeLessThan(from);
    }).toPass({ intervals: [250], timeout: 15_000 });
  };
  const checkAll = async () => {
    await turnWith("ArrowDown", "up");
    await turnWith("Space", "up");
    await turnWith("PageDown", "up");
    await turnWith("ArrowUp", "down");
  };
  await checkAll();
  // The same keys work after clicking into the book text (events forwarded from the iframe).
  await page.getByTestId("book-area").click();
  await checkAll();
  await page.screenshot({ path: path.resolve(__dirname, "__screenshots__", "ui-01-no-arrows.png") });
});

test("reopening resumes at the same page", async ({ page }) => {
  await openBook(page);
  await turnPast(page, 3);
  const before = await settledFooter(page);
  const shownPage = await currentPage(page);
  // Progress is saved 500 ms after the last page turn; wait until IndexedDB has it.
  await expect.poll(() => savedPage(page)).toBe(shownPage);

  await page.reload();
  await expect(bottomBar(page)).toHaveText(before, { timeout: 15_000 });
});

test("1 page / 2 pages switches the column count", async ({ page }) => {
  await openBook(page);
  await expect.poll(() => columnCount(page)).toBe("2");
  await page.getByRole("button", { name: "1 page", exact: true }).click();
  await expect.poll(() => columnCount(page)).toBe("1");
  await expect(page.getByRole("button", { name: "1 page", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "2 pages" }).click();
  await expect.poll(() => columnCount(page)).toBe("2");
});

test("text runs from the top bar to the bottom bar", async ({ page }) => {
  await page.setViewportSize({ width: 1260, height: 766 });
  await openBook(page);
  await page.getByRole("button", { name: "1 page", exact: true }).click();
  await expect.poll(() => columnCount(page)).toBe("1");
  await readerGoTo(page, { charOffset: TRUTH_OFFSET });
  await expect.poll(() => currentPage(page)).toBeGreaterThanOrEqual(TRUTH_PAGE);
  await page.mouse.move(630, 380);
  await page.waitForTimeout(500);
  const rects = () =>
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
  // The book iframe spans the whole paginator; the margin only sizes the empty rows inside it.
  await expect(async () => {
    const r = await rects();
    expect(r.frame && r.top && r.bottom).toBeTruthy();
    expect(Math.abs(r.frame!.top - r.top!.bottom)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.bottom!.top - r.frame!.bottom)).toBeLessThanOrEqual(1);
  }).toPass({ timeout: 5_000 });
  await page.screenshot({ path: path.resolve(__dirname, "__screenshots__", "ui-13-taller.png") });
});

test("text size changes the layout, not the virtual page count", async ({ page }) => {
  await openBook(page);
  await expect(page.getByTestId("text-size")).toHaveText("100%");
  await expect.poll(() => bookFontSize(page)).toBeGreaterThan(0);
  const baseSize = await bookFontSize(page);
  await page.getByRole("button", { name: "Larger text" }).click();
  await page.getByRole("button", { name: "Larger text" }).click();
  await expect(page.getByTestId("text-size")).toHaveText("120%");
  // The size reached the book itself, not just the label.
  await expect.poll(() => bookFontSize(page)).toBeCloseTo(baseSize * 1.2, 0);
  await expect(pageCount(page)).toHaveText(new RegExp(`^\\d+/${TOTAL}$`));
});

test("settings survive a reload", async ({ page }) => {
  await openBook(page);
  await page.getByRole("button", { name: "1 page", exact: true }).click();
  await page.getByRole("button", { name: "Larger text" }).click();
  await expect(page.getByTestId("text-size")).toHaveText("110%");

  await page.reload();
  await expect(pageCount(page)).toHaveText(new RegExp(`^\\d+/${TOTAL}$`), { timeout: 15_000 });
  await expect(page.getByTestId("text-size")).toHaveText("110%");
  await expect(page.getByRole("button", { name: "1 page", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => columnCount(page)).toBe("1");
  expect(await page.evaluate(() => localStorage.getItem("reader-settings-v1"))).toContain('"textSize":110');
});

test("a narrow window always shows one page", async ({ page }) => {
  // 800 px: under the 900 px two-page rule but still the desktop layout, which has the 1/2 pages
  // buttons. (Below 768 px is the phone layout, without them: mobile.spec.ts checks one page there.)
  await page.setViewportSize({ width: 800, height: 800 });
  await openBook(page);
  // The user's choice stays "2 pages", but the effective layout is 1.
  await expect(page.getByRole("button", { name: "2 pages" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => columnCount(page)).toBe("1");
});

test("a book area under 900 px gets one page even when the window is wider", async ({ page }) => {
  // 1100 px window with the pinned sidebar open: the window is >= 900, the book area is not.
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.addInitScript(() =>
    localStorage.setItem("reader-settings-v1", JSON.stringify({ state: { sidebarOpen: true, sidebarPinned: true }, version: 0 })),
  );
  await openBook(page);
  const widths = await page.evaluate(() => ({
    window: window.innerWidth,
    main: document.querySelector("main")!.getBoundingClientRect().width,
    text: document.querySelector('[data-testid="book-area"]')!.getBoundingClientRect().width,
  }));
  expect(widths.window).toBeGreaterThanOrEqual(900);
  expect(widths.text).toBe(widths.main); // no gutters for side arrows any more
  expect(widths.text).toBeLessThan(900);
  await expect.poll(() => columnCount(page)).toBe("1");
});

// Book content renders in blob: iframes that inherit the page's policy: neither blob:
// scripts nor inline <script> in a book may run. Every page needs it, because opening a book
// from the Library is a client-side navigation inside the Library's document.
for (const url of ["/", "/read/anything"]) {
  test(`${url} is served with a script-blocking Content-Security-Policy`, async ({ page }) => {
    const response = await page.goto(url);
    const csp = response?.headers()["content-security-policy"] ?? "";
    const scriptSrc = csp.split(";").find((d) => d.trim().startsWith("script-src")) ?? "";
    expect(scriptSrc).toContain("'self'");
    expect(scriptSrc).not.toContain("blob:");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
  });
}

test("scripts inside a book's blob: iframe don't run", async ({ page }) => {
  await page.goto("/read/anything");
  await expect(page.getByText("Book not found")).toBeVisible();
  // Load a page the way foliate loads a book section: a same-origin blob: document in an
  // iframe with allow-scripts. It tries an inline <script>, an onerror= handler and a blob: script.
  // Positive control: an inline <style> (allowed by style-src) must apply, which proves the
  // frame really loaded and was parsed; otherwise "nothing ran" would prove nothing.
  const result = await page.evaluate(async () => {
    const w = window as unknown as Record<string, unknown>;
    const blobScript = URL.createObjectURL(new Blob(["parent.__blob = 1"], { type: "text/javascript" }));
    const html =
      `<html><head><style>#loaded { color: rgb(1, 2, 3); }</style></head>` +
      `<body><p id="loaded">book text</p><script>parent.__inline = 1</script>` +
      `<img src="missing.png" onerror="parent.__onerror = 1"><script src="${blobScript}"></script></body></html>`;
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-same-origin allow-scripts");
    const loaded = new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
    frame.src = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    document.body.append(frame);
    await loaded;
    await new Promise((resolve) => setTimeout(resolve, 500)); // give the img error and scripts a chance
    return {
      loadedText: frame.contentDocument?.getElementById("loaded")?.textContent ?? null,
      styleApplied: (() => {
        const el = frame.contentDocument?.getElementById("loaded");
        return el ? getComputedStyle(el).color : null;
      })(),
      inline: w.__inline ?? null,
      onerror: w.__onerror ?? null,
      blob: w.__blob ?? null,
    };
  });
  expect(result).toEqual({
    loadedText: "book text",
    styleApplied: "rgb(1, 2, 3)",
    inline: null,
    onerror: null,
    blob: null,
  });
});

test("a missing book shows Book not found with a way back", async ({ page }) => {
  await page.goto("/read/does-not-exist");
  await expect(page.getByText("Book not found")).toBeVisible();
  await page.getByRole("link", { name: /Library/ }).click();
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
});

test("screenshot: reader core", async ({ page }) => {
  await openBook(page);
  await turnPast(page, 6);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.resolve(__dirname, "__screenshots__", "reader-core.png") });
  await page.getByRole("button", { name: "1 page", exact: true }).click();
  await expect.poll(() => columnCount(page)).toBe("1");
  await page.mouse.move(640, 360);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.resolve(__dirname, "__screenshots__", "reader-core-1page.png") });
});

test.describe("auto-hide", () => {
  /** Past the 3000 ms delay plus the 200 ms fade. */
  const HIDE_WAIT = 3500;
  const topBar = (page: Page) => page.getByTestId("top-bar");
  const ambientChapter = (page: Page) => page.getByTestId("ambient-chapter");
  const ambientPage = (page: Page) => page.getByTestId("ambient-page");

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
    await expect.poll(() => shownOpacity(ambientChapter(page))).toBe(1 - opacity);
    await expect.poll(() => shownOpacity(ambientPage(page))).toBe(1 - opacity);
  };
  const pinButton = (page: Page) => page.getByTestId("sidebar").getByRole("button", { name: "Pin sidebar" });

  /** Points in the middle of the page, and in the top and bottom bar areas (1280×720). */
  const MIDDLE = { x: 800, y: 360 };
  const TOP = { x: 900, y: 24 };
  const BOTTOM = { x: 900, y: 720 - 24 };

  /**
   * Opens the book on the "Chapter I." page (so there is a chapter to show) with the sidebar open,
   * then unpins it and parks the mouse in the middle of the page. `pinned` skips the unpinning.
   */
  async function openUnpinned(page: Page, { pinned = false } = {}) {
    await page.addInitScript(() =>
      localStorage.setItem("reader-settings-v1", JSON.stringify({ state: { sidebarOpen: true, sidebarPinned: true }, version: 0 })),
    );
    await openBook(page);
    await readerGoTo(page, { charOffset: TRUTH_OFFSET });
    await expect(pageCount(page)).toHaveText(`${TRUTH_PAGE}/${TOTAL}`, { timeout: 15_000 });
    if (!pinned) {
      await pinButton(page).click();
      await expect(pinButton(page)).toHaveAttribute("aria-pressed", "false");
    }
    await page.mouse.move(MIDDLE.x, MIDDLE.y);
  }

  /** Opens the book on the "Chapter I." page with the sidebar open and unpinned (no clicks yet). */
  async function openWithOverlay(page: Page) {
    await page.addInitScript(() =>
      localStorage.setItem("reader-settings-v1", JSON.stringify({ state: { sidebarOpen: true, sidebarPinned: false }, version: 0 })),
    );
    await openBook(page);
    await readerGoTo(page, { charOffset: TRUTH_OFFSET });
    await expect(pageCount(page)).toHaveText(`${TRUTH_PAGE}/${TOTAL}`, { timeout: 15_000 });
  }

  test("pinning and unpinning with the mouse leaves no hold behind (one instant move away)", async ({ page }) => {
    await openWithOverlay(page);
    await pinButton(page).click();
    await expect(pinButton(page)).toHaveAttribute("aria-pressed", "true");
    await pinButton(page).click();
    await expect(pinButton(page)).toHaveAttribute("aria-pressed", "false");
    // One jump, no intermediate pointer events over the sidebar.
    await page.mouse.move(MIDDLE.x, MIDDLE.y);
    await page.waitForTimeout(HIDE_WAIT);
    await expectBars(page, 0);
  });

  test("pinning and unpinning with the keyboard leaves no hold behind", async ({ page }) => {
    await openWithOverlay(page);
    await page.mouse.move(MIDDLE.x, MIDDLE.y);
    // Start on "Hide sidebar", then Tab past Search to Pin: keyboard focus, so :focus-visible.
    await page.getByTestId("sidebar").getByRole("button", { name: "Hide sidebar" }).focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(pinButton(page)).toBeFocused();
    expect(await pinButton(page).evaluate((el) => el.matches(":focus-visible"))).toBe(true);
    await page.keyboard.press("Enter");
    await expect(pinButton(page)).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Enter");
    await expect(pinButton(page)).toHaveAttribute("aria-pressed", "false");
    // Focus leaves the sidebar the way a jump moves it. (A click on the page or Escape would
    // close the overlay sidebar, and its unmount releases the hold anyway, hiding the bug.)
    await page.getByTestId("book-area").focus();
    await page.waitForTimeout(HIDE_WAIT);
    await expectBars(page, 0);
  });

  for (const order of ["bookmark, then unpin", "unpin, then bookmark"] as const) {
    test(`Space after hiding doesn't press a mouse-clicked button (${order})`, async ({ page }) => {
      await openUnpinned(page, { pinned: true });
      const unpin = async () => {
        await pinButton(page).click();
        await expect(pinButton(page)).toHaveAttribute("aria-pressed", "false");
      };
      if (order === "unpin, then bookmark") await unpin();
      await page.getByTestId("bookmark-toggle").click();
      await expect(page.getByTestId("page-bookmark-marker")).toBeVisible();
      if (order === "bookmark, then unpin") await unpin();
      await page.mouse.move(MIDDLE.x, MIDDLE.y);
      await page.waitForTimeout(HIDE_WAIT);
      await expectBars(page, 0);

      // Focus was on the clicked pin button or bookmark toggle: Space must turn the page, not
      // press it again (re-pin, or remove the bookmark).
      const from = await currentPage(page);
      await expect(async () => {
        await page.keyboard.press("Space");
        expect(await currentPage(page)).toBeGreaterThan(from);
      }).toPass({ intervals: [250], timeout: 15_000 });
      await expect(pinButton(page)).toHaveAttribute("aria-pressed", "false");
      await readerGoTo(page, { charOffset: TRUTH_OFFSET });
      await expect(pageCount(page)).toHaveText(`${TRUTH_PAGE}/${TOTAL}`, { timeout: 15_000 });
      await expect(page.getByTestId("page-bookmark-marker")).toBeVisible();
    });
  }

  test("with the overlay sidebar open, the bars dim like the page (no bright bands), in dark", async ({ page }) => {
    await openUnpinned(page);
    await page.getByRole("button", { name: "Appearance" }).click();
    await page.getByRole("menuitemradio", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.keyboard.press("Escape"); // focus back on Aa (keyboard): the bars stay up
    await expect(page.getByRole("menu")).toBeHidden();
    await page.mouse.move(TOP.x, TOP.y);
    await expectBars(page, 1);
    await expect(page.getByTestId("sidebar-backdrop")).toBeVisible();
    await page.waitForTimeout(300); // let any fade-in of the dimming settle
    // An empty spot in the top bar, and an empty spot on the page margin between the columns.
    const bar = (await extremes(page, { x: 640, y: 20, width: 6, height: 6 })).brightest;
    const margin = (await extremes(page, { x: 620, y: 620, width: 6, height: 6 })).brightest;
    for (let i = 0; i < 3; i++) expect(Math.abs(bar[i] - margin[i]), `channel ${i}: bar ${bar} vs page ${margin}`).toBeLessThanOrEqual(2);
  });

  for (const close of ["Escape", "a click on the bar"] as const) {
    test(`after a menu closes (${close}) with the pointer resting on the bar, the bars stay`, async ({ page }) => {
      await openUnpinned(page);
      const aa = page.getByRole("button", { name: "Appearance" });
      await aa.hover();
      await aa.click();
      await expect(page.getByRole("menu")).toBeVisible();
      if (close === "Escape") await page.keyboard.press("Escape");
      else await topBar(page).locator("h1").click();
      await expect(page.getByRole("menu")).toBeHidden();
      // Take keyboard focus out of the bar, so only the resting pointer can hold the bars.
      await page.getByTestId("book-area").focus();
      await page.waitForTimeout(HIDE_WAIT);
      await expectBars(page, 1);
    });
  }

  test("the bars hide 3 s after unpinning, leaving the chapter, the page count and the book area as they were", async ({ page }) => {
    await openUnpinned(page);
    const area = page.getByTestId("book-area");
    const before = await area.boundingBox();
    const label = await chapterLabel(page).textContent();
    const count = await pageCount(page).textContent();
    await page.waitForTimeout(HIDE_WAIT);

    await expectBars(page, 0);
    await expect(ambientChapter(page)).toBeVisible();
    await expect(ambientChapter(page)).toHaveText(label!);
    await expect(ambientPage(page)).toHaveText(ANY_COUNT);
    await expect(ambientPage(page)).toHaveText(count!);
    const zone = (await page.getByTestId("bar-zone-bottom").boundingBox())!;
    const ambient = (await ambientPage(page).boundingBox())!;
    expect(ambient.x).toBeGreaterThan(zone.x + zone.width / 2);
    expect(ambient.y).toBeGreaterThanOrEqual(zone.y);
    expect(ambient.y + ambient.height).toBeLessThanOrEqual(zone.y + zone.height);
    // Review Focus 4: hiding doesn't resize the book area (a resize would re-paginate).
    expect(await area.boundingBox()).toEqual(before);
    await expect(pageCount(page)).toHaveText(count!);

    // Page-turn keys turn the page without bringing the bars back.
    const from = await currentPage(page);
    await expect(async () => {
      await page.keyboard.press("ArrowRight");
      expect(await currentPage(page)).toBeGreaterThan(from);
    }).toPass({ intervals: [250], timeout: 15_000 });
    await expect(ambientPage(page)).toHaveText(`${await currentPage(page)}/${TOTAL}`);
    await expectBars(page, 0);

    // Moving over the page doesn't bring them back either.
    for (const [x, y] of [[400, 100], [700, 300], [1000, 500], [1200, 640], [300, 600]]) await page.mouse.move(x, y, { steps: 5 });
    await page.waitForTimeout(500);
    await expectBars(page, 0);
  });

  test("moving into the top or bottom bar area brings the bars back, and they stay while the pointer rests there", async ({ page }) => {
    await openUnpinned(page);
    await page.waitForTimeout(HIDE_WAIT);
    await expectBars(page, 0);

    await page.mouse.move(TOP.x, TOP.y, { steps: 5 });
    await expectBars(page, 1);
    // Review Focus 3: no hiding while the pointer rests on a bar (the overlay sidebar is open,
    // so this also checks its backdrop doesn't take the pointer from the bar).
    await page.waitForTimeout(HIDE_WAIT);
    await expectBars(page, 1);

    await page.mouse.move(MIDDLE.x, MIDDLE.y, { steps: 5 });
    await page.waitForTimeout(HIDE_WAIT);
    await expectBars(page, 0);
    await page.mouse.move(BOTTOM.x, BOTTOM.y, { steps: 5 });
    await expectBars(page, 1);
  });

  test("hidden, a click on the page reaches the page, not the faded sidebar backdrop", async ({ page }) => {
    await openUnpinned(page);
    const url = page.url();
    await page.waitForTimeout(HIDE_WAIT);
    await expectBars(page, 0);
    const count = await pageCount(page).textContent();

    await page.mouse.click(MIDDLE.x, MIDDLE.y);
    await page.waitForTimeout(500);
    expect(page.url()).toBe(url);
    await expect(pageCount(page)).toHaveText(count!);
    // The backdrop would have closed the sidebar.
    await expect(page.getByTestId("sidebar")).toHaveCount(1);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("reader-settings-v1") ?? "{}").state.sidebarOpen)).toBe(true);
    await expect.poll(() => shownOpacity(page.getByTestId("sidebar"))).toBe(0);
    await expectBars(page, 0);
  });

  test.describe("touch", () => {
    test.use({ hasTouch: true });

    test("a tap in the bottom bar area brings the bars back", async ({ page }) => {
      await openUnpinned(page);
      await page.waitForTimeout(HIDE_WAIT);
      await expectBars(page, 0);
      await page.touchscreen.tap(BOTTOM.x, BOTTOM.y);
      await expectBars(page, 1);
    });

    /**
     * The centre of an element. Measure it while shown: hidden, the bars and the overlay sidebar
     * slide out of view (#18), and the tap is meant for where the user saw the control.
     */
    const centre = async (loc: Locator) => {
      const b = (await loc.boundingBox())!;
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };

    /**
     * The tap-reveal guard (useTapRevealGuard). With reduced motion the reveal is instant: the
     * control the user saw snaps back under the finger before the tap's click arrives, so without
     * the guard the click would press it. (With the 200 ms slide the control is still on its way
     * back, so the click would miss it either way, and these tests would prove nothing.)
     */
    test.describe("reduced motion", () => {
      test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: "reduce" }));

      /**
       * A tap held for 100 ms, like a finger. `touchscreen.tap` lifts at once, racing the reveal's
       * render: the click then sometimes still lands on the hidden layer, so a missing guard
       * passed some runs. Held, the revealed control is under the finger when it lifts.
       */
      const fingerTap = async (page: Page, { x, y }: { x: number; y: number }) => {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        await page.waitForTimeout(100);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await cdp.detach();
      };

      test("a tap on a hidden bar's button only brings the bars back; it doesn't press the button", async ({ page }) => {
        await openUnpinned(page);
        const next = await centre(bottomBar(page).getByRole("button", { name: "Next page" }));
        await page.waitForTimeout(HIDE_WAIT);
        await expectBars(page, 0);
        const count = await pageCount(page).textContent();
        await fingerTap(page, next);
        await expectBars(page, 1);
        await page.waitForTimeout(1000);
        await expect(pageCount(page)).toHaveText(count!);

        // Shown, a tap presses it as usual.
        await page.touchscreen.tap(next.x, next.y);
        await expect.poll(() => currentPage(page), { timeout: 15_000 }).toBeGreaterThan(Number(count!.split("/")[0]));
      });

      test("a tap in the top zone over the faded sidebar doesn't press the sidebar's button", async ({ page }) => {
        await openUnpinned(page);
        // The sidebar's "Hide sidebar" button sits inside the top zone's height. Hidden, the
        // sidebar is out of the way, so the tap reaches the zone, and the instant reveal puts the
        // button back under the finger before the click.
        const hide = await centre(page.getByTestId("sidebar").getByRole("button", { name: "Hide sidebar" }));
        await page.waitForTimeout(HIDE_WAIT);
        await expectBars(page, 0);
        await fingerTap(page, hide);
        await expectBars(page, 1);
        await page.waitForTimeout(1000);
        await expect(page.getByTestId("sidebar")).toHaveCount(1);
      });

      test("a tap on the hidden Library link doesn't navigate", async ({ page }) => {
        await openUnpinned(page);
        // Close the sidebar, or the shown sidebar would cover the link once the bars come back.
        await page.getByTestId("sidebar").getByRole("button", { name: "Hide sidebar" }).click();
        await page.mouse.move(MIDDLE.x, MIDDLE.y);
        const url = page.url();
        const link = await centre(topBar(page).getByRole("link", { name: "Library" }));
        await page.waitForTimeout(HIDE_WAIT);
        await expectBars(page, 0);
        await fingerTap(page, link);
        await expectBars(page, 1);
        await page.waitForTimeout(1000);
        expect(page.url()).toBe(url);
      });
    });
  });

  test("the bars stay while a menu is open, and hide once it is closed with the mouse", async ({ page }) => {
    await openUnpinned(page);
    await page.getByRole("button", { name: "Appearance" }).click();
    await expect(page.getByRole("menu")).toBeVisible();
    await page.waitForTimeout(HIDE_WAIT);
    await expectBars(page, 1);

    // Closed with the mouse (a click outside it, on the title): the Aa button may keep focus,
    // but that must not hold the bars (only keyboard focus does).
    await topBar(page).locator("h1").click();
    await expect(page.getByRole("menu")).toBeHidden();
    await page.mouse.move(MIDDLE.x, MIDDLE.y, { steps: 5 });
    await page.waitForTimeout(HIDE_WAIT);
    await expectBars(page, 0);
  });

  test("keyboard focus in a bar shows the bars and holds them; focus moving to the book lets go", async ({ page }) => {
    await openUnpinned(page);
    await page.waitForTimeout(HIDE_WAIT);
    await expectBars(page, 0);

    // Shift+Tab from the book area lands on the top bar's last control (Aa).
    await page.getByTestId("book-area").focus();
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("button", { name: "Appearance" })).toBeFocused();
    await expectBars(page, 1);
    await page.waitForTimeout(HIDE_WAIT);
    await expectBars(page, 1);

    // As after a sidebar or slider jump: focus goes to the book area, so no hold is left behind.
    await page.getByTestId("book-area").focus();
    await page.waitForTimeout(HIDE_WAIT);
    await expectBars(page, 0);
  });

  test("pinned, the bars never hide and no ambient labels show", async ({ page }) => {
    await openUnpinned(page, { pinned: true });
    await page.waitForTimeout(HIDE_WAIT);
    await expectBars(page, 1);
  });

  test("the bookmark marker stays visible while the bars are hidden", async ({ page }) => {
    await openUnpinned(page);
    await page.getByTestId("bookmark-toggle").click();
    const marker = page.getByTestId("page-bookmark-marker");
    await expect(marker).toBeVisible();
    await page.mouse.move(MIDDLE.x, MIDDLE.y, { steps: 5 });
    await page.waitForTimeout(HIDE_WAIT);
    await expectBars(page, 0);
    await expect(marker).toBeVisible();
    expect(await shownOpacity(marker)).toBe(1);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`screenshot: ${theme}, hidden and shown`, async ({ page }) => {
      await openUnpinned(page);
      if (theme === "dark") {
        await page.getByRole("button", { name: "Appearance" }).click();
        await page.getByRole("menuitemradio", { name: "Dark" }).click();
        await expect(page.locator("html")).toHaveClass(/dark/);
        await topBar(page).locator("h1").click(); // close the menu
        await page.mouse.move(MIDDLE.x, MIDDLE.y, { steps: 5 });
      }
      const suffix = theme === "dark" ? "-dark" : "";
      await page.waitForTimeout(HIDE_WAIT);
      await expectBars(page, 0);
      await page.screenshot({ path: path.resolve(__dirname, "__screenshots__", `ui-08-hidden${suffix}.png`) });
      await page.mouse.move(TOP.x, TOP.y, { steps: 5 });
      await expectBars(page, 1); // waits until the fade-in has finished (opacity exactly 1)
      await page.screenshot({ path: path.resolve(__dirname, "__screenshots__", `ui-08-shown${suffix}.png`) });
    });
  }
});
