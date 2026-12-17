import { describe, expect, it } from "vitest";
import { DuplicateBookError, StorageQuotaError, StorageUnavailableError } from "../store/library-store";
import { ImportError } from "./import-book";
import { importErrorMessage } from "./import-messages";

describe("importErrorMessage", () => {
  it.each([
    ["not-epub", "That file isn't an EPUB."],
    ["corrupt", "This EPUB seems to be damaged."],
    ["too-large", "Books up to 100 MB are supported."],
    ["drm", "This book is DRM-protected and can't be opened."],
  ] as const)("maps ImportError %s", (reason, text) => {
    expect(importErrorMessage(new ImportError(reason, "x"))).toBe(text);
  });

  it("maps storage and duplicate errors", () => {
    expect(importErrorMessage(new StorageUnavailableError())).toBe(
      "Your browser is blocking storage, so books can't be saved (private mode?).",
    );
    expect(importErrorMessage(new StorageQuotaError())).toBe("Not enough browser storage to add this book.");
    expect(importErrorMessage(new DuplicateBookError())).toBe("Already in your library");
  });

  it("falls back to a generic message", () => {
    expect(importErrorMessage(new Error("boom"))).toBe("Couldn't add this book.");
    expect(importErrorMessage("weird")).toBe("Couldn't add this book.");
  });
});
