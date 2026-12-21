import path from "node:path";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { pageCount } from "./footer";
import { readerGoTo } from "./reader-hook";

// Measures how many characters one screen holds, next to the page count the bottom bar shows.
// It only records data for now (annotations); the page-size change in the plan adds the assertion.

const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);

export type Step = { count: string; charOffset: number; endCharOffset: number };

const relocated = (page: Page) => page.evaluate(() => window.__readerTest?.relocate() ?? null);

/** The bottom bar text once two reads 100 ms apart agree (it can lag a relocate by a render). */
async function settledCount(page: Page): Promise<string> {
  let last = "";
  await expect(async () => {
    const now = (await pageCount(page).textContent()) ?? "";
    const same = now === last;
    last = now;
    expect(same).toBe(true);
  }).toPass({ intervals: [100], timeout: 5_000 });
  return last;
}

/**
 * Goes to offset 0, then presses ArrowRight `turns` times. After each turn it waits for the hook's
 * charOffset to change and records the screen. Asserts that the walk moves forward every turn.
 * (foliate ignores a turn while the previous one settles, so the press is retried until it lands.)
 */
export async function walkScreens(page: Page, turns: number): Promise<Step[]> {
  await readerGoTo(page, { charOffset: 0 });
  await expect.poll(() => relocated(page)).not.toBeNull();
  const steps: Step[] = [];
  let prev = (await relocated(page))!.charOffset;
  for (let i = 0; i < turns; i++) {
    let now = prev;
    let end = prev;
    await expect(async () => {
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(50);
      const r = (await relocated(page))!;
      expect(r.charOffset).not.toBe(prev);
      now = r.charOffset;
      end = r.endCharOffset;
    }).toPass({ intervals: [250], timeout: 15_000 });
    expect(now, `turn ${i + 1} moves forward`).toBeGreaterThan(prev);
    steps.push({ count: await settledCount(page), charOffset: now, endCharOffset: end });
    prev = now;
  }
  return steps;
}

const cases = [
  { name: "1260x766, 1 page", width: 1260, height: 766, pages: 1, turns: 150 },
  { name: "1920x1080, 1 page", width: 1920, height: 1080, pages: 1, turns: 40 },
  { name: "1920x1080, 2 pages", width: 1920, height: 1080, pages: 2, turns: 40 },
];

function annotate(info: TestInfo, name: string, steps: Step[]) {
  const sizes = steps.map((s) => s.endCharOffset - s.charOffset);
  const max = Math.max(...sizes);
  info.annotations.push({ type: `${name}: max chars per screen`, description: String(max) });
  const odd: string[] = [];
  const num = (s: Step) => Number(s.count.split("/")[0]);
  for (let i = 1; i < steps.length; i++) {
    const d = num(steps[i]) - num(steps[i - 1]);
    if (d > 1 || d === 0)
      odd.push(`${d === 0 ? "repeat" : `skip +${d}`} at turn ${i + 1}: ${steps[i - 1].count} -> ${steps[i].count} (chars ${steps[i - 1].charOffset}-${steps[i - 1].endCharOffset} -> ${steps[i].charOffset}-${steps[i].endCharOffset})`);
  }
  info.annotations.push({ type: `${name}: steps where the count skipped or repeated`, description: `${odd.length}: ${odd.join("; ")}` });
}

for (const c of cases) {
  test(`measure: characters per screen (${c.name})`, async ({ page }, info) => {
    await page.addInitScript((pages) => {
      localStorage.setItem("reader-settings-v1", JSON.stringify({ state: { sidebarOpen: false, pages }, version: 0 }));
    }, c.pages);
    await page.setViewportSize({ width: c.width, height: c.height });
    await page.goto("/");
    await expect(page.getByText("Your library is empty.")).toBeVisible();
    await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
    await page.getByTestId("book-card").first().click();
    await expect(page).toHaveURL(/\/read\//);
    await expect(pageCount(page)).toHaveText(/^\d+\/489$/, { timeout: 15_000 });

    const steps = await walkScreens(page, c.turns);
    expect(steps).toHaveLength(c.turns);
    annotate(info, c.name, steps);
  });
}
