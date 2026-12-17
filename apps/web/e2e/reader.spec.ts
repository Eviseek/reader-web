import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// Facts about the fixture (see fixture-facts.md): 733,276 visible chars → 489 virtual pages.
const TOTAL = 489;
const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);
const footer = (page: Page) => page.getByTestId("reader-footer");

/** Imports Pride and Prejudice into an empty library and opens it. */
async function openBook(page: Page) {
  await page.goto("/");
  // Wait for the library to hydrate and load, or the file input has no handler yet.
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await expect(footer(page)).toContainText(`of ${TOTAL}`, { timeout: 15_000 });
}

/** The current virtual page number shown in the footer. */
async function currentPage(page: Page): Promise<number> {
  const text = (await footer(page).textContent()) ?? "";
  const m = /p\. (\d+) of/.exec(text);
  if (!m) throw new Error(`Unexpected footer: ${text}`);
  return Number(m[1]);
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

/** foliate's paginator attribute: how many columns (pages) the book is laid out in. */
const columnCount = (page: Page) =>
  page.evaluate(() => {
    const view = document.querySelector("foliate-view") as (Element & { renderer?: Element }) | null;
    return view?.renderer?.getAttribute("max-column-count") ?? null;
  });

test("the page responds to arrows and the footer counts virtual pages", async ({ page }) => {
  await openBook(page);
  await expect(footer(page)).toContainText(`p. 1 of ${TOTAL}`);

  await turnPast(page, 3);
  const after = await currentPage(page);

  // One screen can hold less than a 1,500-char virtual page, so a single ‹ may stay on the
  // same virtual page (accepted in the spec). Keep clicking until it goes down.
  await expect(async () => {
    await page.getByRole("button", { name: "Previous page" }).click();
    expect(await currentPage(page)).toBeLessThan(after);
  }).toPass({ intervals: [250], timeout: 15_000 });

  // Keys still turn pages after clicking into the book (focus is then inside its iframe).
  await page.getByTestId("book-area").click();
  await turnPast(page, after);
});

test("reopening resumes at the same page", async ({ page }) => {
  await openBook(page);
  await turnPast(page, 3);
  const before = await footer(page).textContent();
  // Progress is saved 500 ms after the last page turn; give it time to land in IndexedDB.
  await page.waitForTimeout(1000);

  await page.reload();
  await expect(footer(page)).toHaveText(before!, { timeout: 15_000 });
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
  await page.getByRole("button", { name: "Larger text" }).click();
  await page.getByRole("button", { name: "Larger text" }).click();
  await expect(page.getByTestId("text-size")).toHaveText("120%");
  await expect(footer(page)).toContainText(`of ${TOTAL}`);
});

test("settings survive a reload", async ({ page }) => {
  await openBook(page);
  await page.getByRole("button", { name: "1 page", exact: true }).click();
  await page.getByRole("button", { name: "Larger text" }).click();
  await expect(page.getByTestId("text-size")).toHaveText("110%");

  await page.reload();
  await expect(footer(page)).toContainText(`of ${TOTAL}`, { timeout: 15_000 });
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

test("the reader is served with a script-blocking Content-Security-Policy", async ({ page }) => {
  const response = await page.goto("/read/anything");
  const csp = response?.headers()["content-security-policy"] ?? "";
  const scriptSrc = csp.split(";").find((d) => d.trim().startsWith("script-src")) ?? "";
  expect(scriptSrc).toContain("'self'");
  // Book content renders in blob: iframes that inherit this policy: neither blob: scripts
  // nor inline <script> in a book may run.
  expect(scriptSrc).not.toContain("blob:");
  expect(scriptSrc).not.toContain("'unsafe-inline'");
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
