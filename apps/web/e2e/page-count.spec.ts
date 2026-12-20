import path from "node:path";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { pageCount } from "./footer";
import { PAGE_SIZE } from "@reader/shared";
import { ANY_COUNT } from "./fixture-facts";
import { readerGoTo } from "./reader-hook";

// Measures how many characters one screen holds, next to the page count the bottom bar shows.
// The measuring tests record data as annotations. The walk tests assert how the count moves.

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
 * Foliate ignores a turn while the previous one settles, so a press can be lost. A press that
 * landed can also report late. So the loop re-reads the offset first, presses only if it has not
 * moved, then gives the relocate a full second before it looks again (never two presses in a row).
 */
export async function walkScreens(page: Page, turns: number): Promise<Step[]> {
  await readerGoTo(page, { charOffset: 0 });
  await expect.poll(() => relocated(page)).not.toBeNull();
  const steps: Step[] = [];
  let prev = (await relocated(page))!.charOffset;
  for (let i = 0; i < turns; i++) {
    let r = (await relocated(page))!;
    await expect(async () => {
      r = (await relocated(page))!;
      if (r.charOffset === prev) {
        await page.keyboard.press("ArrowRight");
        for (let waited = 0; waited < 1_000 && r.charOffset === prev; waited += 50) {
          await page.waitForTimeout(50);
          r = (await relocated(page))!;
        }
      }
      expect(r.charOffset).not.toBe(prev);
    }).toPass({ intervals: [0], timeout: 20_000 });
    expect(r.charOffset, `turn ${i + 1} moves forward`).toBeGreaterThan(prev);
    steps.push({ count: await settledCount(page), charOffset: r.charOffset, endCharOffset: r.endCharOffset });
    prev = r.charOffset;
  }
  return steps;
}

const cases: { name: string; width: number; height: number; pages: number; turns: number; textSize?: number }[] = [
  { name: "390x844 text 140%, 1 page", width: 390, height: 844, pages: 1, turns: 150, textSize: 140 },
  { name: "390x844, 1 page", width: 390, height: 844, pages: 1, turns: 150 },
  { name: "1260x766, 1 page", width: 1260, height: 766, pages: 1, turns: 150 },
  { name: "1920x1080, 1 page", width: 1920, height: 1080, pages: 1, turns: 40 },
  { name: "1920x1080, 2 pages", width: 1920, height: 1080, pages: 2, turns: 40 },
];

function annotate(info: TestInfo, name: string, steps: Step[]) {
  const sizes = steps.map((s) => s.endCharOffset - s.charOffset);
  const max = Math.max(...sizes);
  const median = [...sizes].sort((x, y) => x - y)[Math.floor(sizes.length / 2)];
  info.annotations.push({ type: `${name}: max chars per screen`, description: String(max) });
  info.annotations.push({ type: `${name}: median chars per screen`, description: String(median) });
  const odd: string[] = [];
  const num = (s: Step) => Number(s.count.split("/")[0]);
  for (let i = 1; i < steps.length; i++) {
    const d = num(steps[i]) - num(steps[i - 1]);
    if (d > 1 || d === 0)
      odd.push(`${d === 0 ? "repeat" : `skip +${d}`} at turn ${i + 1}: ${steps[i - 1].count} -> ${steps[i].count} (chars ${steps[i - 1].charOffset}-${steps[i - 1].endCharOffset} -> ${steps[i].charOffset}-${steps[i].endCharOffset})`);
  }
  info.annotations.push({ type: `${name}: steps where the count skipped or repeated`, description: `${odd.length}: ${odd.join("; ")}` });
}

/** Imports the fixture and opens it with the given window and page mode. */
async function openFixtureBook(
  page: Page,
  { width, height, pages, textSize = 100 }: { width: number; height: number; pages: number; textSize?: number },
) {
  await page.addInitScript(
    (state) => localStorage.setItem("reader-settings-v1", JSON.stringify({ state, version: 0 })),
    { sidebarOpen: false, pages, textSize },
  );
  await page.setViewportSize({ width, height });
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles(fixture("pride-and-prejudice.epub"));
  await page.getByTestId("book-card").first().click();
  await expect(page).toHaveURL(/\/read\//);
  await expect(pageCount(page)).toHaveText(ANY_COUNT, { timeout: 15_000 });
}

for (const c of cases) {
  test(`measure: characters per screen (${c.name})`, async ({ page }, info) => {
    test.skip(!process.env.MEASURE, "evidence tool: MEASURE=1 pnpm e2e page-count.spec.ts");
    test.setTimeout(90_000);
    await openFixtureBook(page, c);
    const steps = await walkScreens(page, c.turns);
    expect(steps).toHaveLength(c.turns);
    annotate(info, c.name, steps);
  });
}

/** Count change between each pair of consecutive steps. */
const deltas = (steps: Step[]) => steps.slice(1).map((s, i) => Number(s.count.split("/")[0]) - Number(steps[i].count.split("/")[0]));

// A page is a fixed block of characters, so the count follows how much text a screen holds. When a
// screen holds less than a page (small window or big font) the count can stay for a turn but never
// skips. 140% is the smallest text size at which every 390x844 screen, front matter included,
// holds under 2000 chars (max 1794; 130% reaches 2056). A big screen can hold more than a page, so
// it can jump by more than one; it still never goes back.
test("390×844 with a large font: the count never skips", async ({ page }) => {
  test.setTimeout(90_000);
  await openFixtureBook(page, { width: 390, height: 844, pages: 1, textSize: 140 });
  const steps = await walkScreens(page, 150);
  expect(Math.max(...steps.map((s) => s.endCharOffset - s.charOffset))).toBeLessThan(PAGE_SIZE);
  expect(deltas(steps).filter((x) => x !== 0 && x !== 1)).toEqual([]);
});

test("1-page at 1260×766: the count never goes back or jumps by more than 2", async ({ page }) => {
  test.setTimeout(90_000);
  await openFixtureBook(page, { width: 1260, height: 766, pages: 1 });
  const d = deltas(await walkScreens(page, 150));
  expect(d.filter((x) => x < 0 || x > 2)).toEqual([]);
});
