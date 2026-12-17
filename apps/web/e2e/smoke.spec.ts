import { expect, test } from "@playwright/test";

test("home page shows the Library heading", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
});
