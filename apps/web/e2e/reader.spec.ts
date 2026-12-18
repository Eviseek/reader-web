import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { PAGE_SIZE } from "@reader/shared";
import { bottomBar, chapterLabel, currentPage, pageCount } from "./footer";
import { readerGoTo } from "./reader-hook";

// Facts about the fixture (see fixture-facts.md): 733,276 visible chars → 489 virtual pages.
const TOTAL = 489;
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
  await turnPast(page, 20);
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
  await page.keyboard.press("Space");
  await expect.poll(() => currentPage(page), { timeout: 15_000 }).toBeGreaterThan(jumped);

  // Back at the end for the screenshot.
  await slider.focus();
  await page.keyboard.press("End");
  await expect(pageCount(page)).toHaveText(`${TOTAL}/${TOTAL}`, { timeout: 15_000 });
  await page.keyboard.press("ArrowLeft");
  await expect(pageCount(page)).toHaveText(`${TOTAL - 1}/${TOTAL}`, { timeout: 15_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.resolve(__dirname, "__screenshots__", "ui-04-bottom-bar.png") });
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
  await turnPast(page, 20);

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
  await page.setViewportSize({ width: 700, height: 800 });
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
