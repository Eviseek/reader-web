import path from "node:path";
import { expect, test } from "@playwright/test";

const BLOCKED = "Your browser is blocking storage, so books can't be saved (private mode?).";

test("blocked storage shows an error state, not the empty library, and import toasts", async ({ page }) => {
  // Simulates IndexedDB being unavailable (e.g. Firefox private mode).
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", { value: undefined, configurable: true });
  });
  await page.goto("/");

  await expect(page.getByTestId("library-error")).toHaveText(BLOCKED);
  await expect(page.getByText("Your library is empty.")).toHaveCount(0);

  await page
    .getByTestId("file-input")
    .setInputFiles(path.resolve(__dirname, "fixtures/pride-and-prejudice.epub"));
  await expect(page.getByText(BLOCKED).first()).toBeVisible();
  await expect(page.getByTestId("book-card")).toHaveCount(0);
});
