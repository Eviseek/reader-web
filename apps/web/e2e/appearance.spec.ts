import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);
const shot = (name: string) => path.resolve(__dirname, "__screenshots__", name);

/** Imports Pride and Prejudice into an empty library and opens it. */
async function openBook(page: Page) {
  // These tests are about the full-width reading area; sidebar.spec.ts covers the sidebar.
  await page.addInitScript(() => {
    if (!localStorage.getItem("reader-settings-v1"))
      localStorage.setItem("reader-settings-v1", JSON.stringify({ state: { sidebarOpen: false }, version: 0 }));
  });
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await expect(page.getByTestId("reader-footer")).toContainText("of 489", { timeout: 15_000 });
}

/** Reads a computed style of the book iframe's body or first paragraph. */
const bookStyle = (page: Page, target: "body" | "p", prop: "backgroundColor" | "fontFamily") =>
  page.evaluate(
    ([t, p]) => {
      const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
      const doc = view?.renderer?.getContents()[0]?.doc;
      const el = doc?.querySelector(t);
      return doc && el && doc.defaultView ? (doc.defaultView.getComputedStyle(el) as unknown as Record<string, string>)[p] : "";
    },
    [target, prop] as const,
  );

const fontLoaded = (page: Page, family: string, text = "") =>
  page.evaluate(([f, t]) => {
    const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
    return view?.renderer?.getContents()[0]?.doc.fonts.check(`16px ${f}`, t) ?? false;
  }, [family, text] as const);

/** Turns pages until the shown section has a paragraph (the book opens on an image-only cover). */
async function reachText(page: Page) {
  await expect(async () => {
    if (!(await bookStyle(page, "p", "fontFamily"))) await page.keyboard.press("ArrowRight");
    expect(await bookStyle(page, "p", "fontFamily")).not.toBe("");
  }).toPass({ intervals: [250], timeout: 15_000 });
}

async function choose(page: Page, name: string) {
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("menuitemradio", { name, exact: true }).click();
  await page.keyboard.press("Escape");
}

test("no requests go to Google Fonts", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (/fonts\.(googleapis|gstatic)\.com/.test(r.url())) external.push(r.url());
  });
  await openBook(page);
  await choose(page, "Literata");
  await expect.poll(() => fontLoaded(page, "Literata")).toBe(true);
  expect(external).toEqual([]);
});

test("Dark turns the app and the book dark, and survives a reload", async ({ page }) => {
  await openBook(page);
  await choose(page, "Dark");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect.poll(() => bookStyle(page, "body", "backgroundColor")).toBe("rgb(31, 31, 31)");
  await reachText(page);
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot("reader-dark.png") });

  await page.reload();
  await expect(page.getByTestId("reader-footer")).toContainText("of 489", { timeout: 15_000 });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect.poll(() => bookStyle(page, "body", "backgroundColor")).toBe("rgb(31, 31, 31)");
});

test("Literata applies inside the book and survives a reload", async ({ page }) => {
  await openBook(page);
  await choose(page, "Literata");
  await reachText(page);
  await expect.poll(() => bookStyle(page, "p", "fontFamily")).toContain("Literata");
  await expect.poll(() => fontLoaded(page, "Literata")).toBe(true);
  // Czech diacritics come from the latin-ext face: force it to load, then check it is there.
  await page.evaluate(() => {
    const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
    return view?.renderer?.getContents()[0]?.doc.fonts.load("16px Literata", "ěščřž");
  });
  await expect.poll(() => fontLoaded(page, "Literata", "ěščřž")).toBe(true);
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot("reader-literata.png") });

  await page.reload();
  await expect(page.getByTestId("reader-footer")).toContainText("of 489", { timeout: 15_000 });
  await reachText(page);
  await expect.poll(() => bookStyle(page, "p", "fontFamily")).toContain("Literata");
  await page.getByRole("button", { name: "Appearance" }).click();
  await expect(page.getByRole("menuitemradio", { name: "Literata", exact: true })).toHaveAttribute("aria-checked", "true");
});

test("System follows the OS color scheme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openBook(page);
  await choose(page, "System");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect.poll(() => bookStyle(page, "body", "backgroundColor")).toBe("rgb(31, 31, 31)");
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => bookStyle(page, "body", "backgroundColor")).toBe("rgb(251, 248, 243)");
});

test("the reader doesn't open light and then flip to dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  // Sample the book's background every 10 ms; every distinct value it ever had is recorded.
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __bg: string[] }).__bg = seen;
    setInterval(() => {
      const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
      const doc = view?.renderer?.getContents()[0]?.doc;
      if (!doc?.body || !doc.defaultView) return;
      const bg = doc.defaultView.getComputedStyle(doc.body).backgroundColor;
      if (seen.at(-1) !== bg) seen.push(bg);
    }, 10);
  });
  await openBook(page);
  await page.waitForTimeout(500);
  const seen = await page.evaluate(() => (window as unknown as { __bg: string[] }).__bg);
  expect(seen.length).toBeGreaterThan(0);
  // Before our styles reach a freshly loaded section its own CSS applies for a moment
  // (transparent, or the publisher's white), so only the light THEME color counts as a flip.
  expect(seen).not.toContain("rgb(251, 248, 243)");
  expect(seen.at(-1)).toBe("rgb(31, 31, 31)");
});

test("screenshot: library in dark", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await expect(page.getByTestId("book-card").first()).toBeVisible();
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: /Library/ }).click();
  await expect(page.getByTestId("book-card").first()).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("library-dark.png") });
});

test("the theme script carries the request's nonce and is not blocked by the CSP", async ({ page }) => {
  const violations: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) =>
      ((window as unknown as { __csp: string[] }).__csp ??= []).push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  page.on("console", (m) => {
    if (/content security policy/i.test(m.text())) violations.push(m.text());
  });

  // The served HTML: every inline <script> (next-themes' included) has the header's nonce.
  const response = await page.request.get("/");
  const nonce = /'nonce-([^']+)'/.exec(response.headers()["content-security-policy"] ?? "")?.[1];
  expect(nonce).toBeTruthy();
  const html = await response.text();
  const themeTag = /<script\b[^>]*>(?:(?!<\/script>)[\s\S])*localStorage(?:(?!<\/script>)[\s\S])*<\/script>/.exec(html)?.[0] ?? "";
  expect(themeTag).toContain(`nonce="${nonce}"`);

  // In the browser: choose Dark, reload; `dark` is on <html> before hydration (the script ran).
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await choose(page, "Dark");
  await page.addInitScript(() => {
    // Runs before any page script; the theme script is the first thing in <body>/<head>.
    document.addEventListener("DOMContentLoaded", () =>
      ((window as unknown as { __darkAtDcl: boolean }).__darkAtDcl = document.documentElement.classList.contains("dark")));
  });
  await page.reload({ waitUntil: "commit" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  // undefined until DOMContentLoaded has fired
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __darkAtDcl?: boolean }).__darkAtDcl))
    .toBe(true);
  const blocked = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);
  expect(blocked).toHaveLength(process.env.E2E_PROD ? 1 : 0);
  // A production build's static shell also contains one React-owned inline script
  // (`requestAnimationFrame(...$RT=performance.now())`, a timing mark) without a nonce. It is
  // harmless but reported. Run with E2E_PROD=1 against `next build && next start` to allow it.
  // Its hash is in the console message, so that one script is ignored and nothing else is.
  const REACT_TIMING_SCRIPT = "sha256-7mu4H06fwDCjmnxxr/xNHyuQC6pLTHr4M2E4jXw5WZs=";
  expect(violations.filter((v) => !(process.env.E2E_PROD && v.includes(REACT_TIMING_SCRIPT)))).toEqual([]);
});
