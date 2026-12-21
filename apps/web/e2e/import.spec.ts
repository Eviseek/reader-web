import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const fixture = (name: string) => path.resolve(__dirname, "fixtures", name);
const cards = (page: Page) => page.getByTestId("book-card");

async function addBook(page: Page, name: string) {
  await page.getByTestId("file-input").setInputFiles(fixture(name));
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Your library is empty.")).toBeVisible();
});

test("imports Pride and Prejudice and shows a card", async ({ page }) => {
  await addBook(page, "pride-and-prejudice.epub");
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toContainText("Pride and Prejudice");
  await expect(cards(page).first()).toContainText("Jane Austen");
  await expect(cards(page).first().getByTestId("cover-image")).toBeVisible();
  await expect(page.getByText("Your library is empty.")).toHaveCount(0);
});

test("importing the same book again toasts and keeps one card", async ({ page }) => {
  await addBook(page, "pride-and-prejudice.epub");
  await expect(cards(page)).toHaveCount(1);
  await addBook(page, "pride-and-prejudice.epub");
  await expect(page.getByText("Already in your library")).toBeVisible();
  await expect(cards(page)).toHaveCount(1);
});

test("a book without metadata shows Unknown author and a placeholder cover", async ({ page }) => {
  await addBook(page, "no-meta.epub");
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toContainText("Unknown author");
  await expect(cards(page).first().getByTestId("cover-placeholder")).toBeVisible();
});

const badFiles = [
  ["not-an-epub.epub", "That file isn't an EPUB."],
  ["corrupt.epub", "This EPUB seems to be damaged."],
  ["drm.epub", "This book is DRM-protected and can't be opened."],
] as const;

for (const [file, message] of badFiles) {
  test(`${file} shows an error toast and leaves the library untouched`, async ({ page }) => {
    await addBook(page, "no-meta.epub");
    await expect(cards(page)).toHaveCount(1);
    await addBook(page, file);
    await expect(page.getByText(message)).toBeVisible();
    await expect(cards(page)).toHaveCount(1);
  });
}

test("deleting asks for confirmation and persists across reload", async ({ page }) => {
  await addBook(page, "pride-and-prejudice.epub");
  await addBook(page, "no-meta.epub");
  await expect(cards(page)).toHaveCount(2);

  const card = cards(page).filter({ hasText: "Pride and Prejudice" });
  await card.getByRole("button", { name: "Book actions" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();

  // Cancelling keeps the book.
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(cards(page)).toHaveCount(2);

  await card.getByRole("button", { name: "Book actions" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(page.getByText("Pride and Prejudice")).toHaveCount(0);

  await page.reload();
  await expect(cards(page)).toHaveCount(1);
  await expect(page.getByText("Pride and Prejudice")).toHaveCount(0);
});

test("library screenshot", async ({ page }) => {
  await addBook(page, "pride-and-prejudice.epub");
  await addBook(page, "alice.epub");
  await addBook(page, "no-meta.epub");
  await expect(cards(page)).toHaveCount(3);
  await expect(page.getByTestId("cover-image").first()).toBeVisible();
  await page.screenshot({ path: path.resolve(__dirname, "__screenshots__/library.png") });
});
