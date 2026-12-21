import { readFileSync } from "node:fs";
import path from "node:path";
import { pageOf, totalPages } from "@reader/shared";
import { describe, expect, it } from "vitest";
import { ImportError, MAX_UPLOAD_BYTES, parseEpub } from "./import-book";

const fixture = (name: string) =>
  new File([readFileSync(path.resolve(import.meta.dirname, "../../../e2e/fixtures", name))], name, {
    type: "application/epub+zip",
  });

async function reasonOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ImportError);
    return (e as ImportError).reason;
  }
  throw new Error("expected parseEpub to reject");
}

describe("parseEpub rejections", () => {
  it("rejects files over the size limit before reading them", async () => {
    const file = new File(["x"], "huge.epub");
    Object.defineProperty(file, "size", { value: MAX_UPLOAD_BYTES + 1 });
    expect(await reasonOf(parseEpub(file))).toBe("too-large");
  });

  it("rejects a text file renamed to .epub as not-epub", async () => {
    expect(await reasonOf(parseEpub(fixture("not-an-epub.epub")))).toBe("not-epub");
  });

  it("rejects a truncated zip as corrupt", async () => {
    expect(await reasonOf(parseEpub(fixture("corrupt.epub")))).toBe("corrupt");
  });

  it("rejects an EPUB with encryption.xml as drm", async () => {
    expect(await reasonOf(parseEpub(fixture("drm.epub")))).toBe("drm");
  });
});

describe("parseEpub on no-meta.epub", () => {
  it("defaults title and author, and falls back to spine entries for an empty TOC", async () => {
    const { book, cover } = await parseEpub(fixture("no-meta.epub"));
    expect(book.title).toBe("no-meta");
    expect(book.author).toBe("Unknown author");
    expect(cover).toBeUndefined();
    expect(book.fileHash).toMatch(/^[0-9a-f]{64}$/);
    expect(book.meta.language).toBe("en");

    const { pageMap } = book;
    expect(pageMap.sections.map((s) => s.href)).toEqual(["OEBPS/ch1.xhtml", "OEBPS/ch2.xhtml"]);
    expect(pageMap.sections[0].charCount).toBe(
      "Opening The first section has a heading and a little text. It is enough to make a page.".length,
    );
    expect(pageMap.sections[1].firstChar).toBe(pageMap.sections[0].charCount);
    expect(pageMap.totalChars).toBe(pageMap.sections[0].charCount + pageMap.sections[1].charCount);
    expect(pageMap.toc).toEqual([
      { label: "Opening", href: "OEBPS/ch1.xhtml", depth: 0, charOffset: 0 },
      { label: "Section 2", href: "OEBPS/ch2.xhtml", depth: 0, charOffset: pageMap.sections[0].charCount },
    ]);
  });
});

describe("parseEpub on alice.epub (Gutenberg #11)", () => {
  it("reads metadata, cover, and a nested TOC with fragment offsets", async () => {
    const { book, cover } = await parseEpub(fixture("alice.epub"));
    expect(book.title).toContain("Alice");
    expect(book.author).toBe("Lewis Carroll");
    expect(cover?.size).toBeGreaterThan(0);

    const { pageMap } = book;
    expect(pageMap.totalChars).toBeGreaterThan(100_000);
    expect(totalPages(pageMap)).toBeGreaterThan(50);
    // TOC offsets are within the book and never decrease (chapters come in reading order).
    const offsets = pageMap.toc.map((t) => t.charOffset);
    expect(offsets.length).toBeGreaterThan(5);
    expect([...offsets].sort((a, b) => a - b)).toEqual(offsets);
    for (const o of offsets) expect(o).toBeLessThan(pageMap.totalChars);
    const last = pageMap.toc.find((t) => /CHAPTER XII\b/i.test(t.label));
    expect(last).toBeDefined();
    expect(pageOf(pageMap, last!.charOffset)).toBeGreaterThan(pageOf(pageMap, pageMap.toc[0].charOffset));
  });
});

describe("parseEpub on pride-and-prejudice.epub (Gutenberg #1342)", () => {
  it("reads the title and author Task 6 shows on the card", async () => {
    const { book, cover } = await parseEpub(fixture("pride-and-prejudice.epub"));
    expect(book.title).toBe("Pride and Prejudice");
    expect(book.author).toBe("Jane Austen");
    expect(cover?.size).toBeGreaterThan(0);
    expect(book.pageMap.toc.some((t) => /^chapter i\.$/i.test(t.label))).toBe(true);
  });
});
