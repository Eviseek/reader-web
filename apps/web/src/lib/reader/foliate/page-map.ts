import { PAGE_MAP_VERSION, PAGE_SIZE, type PageMap, type PageMapSection, type TocEntry } from "@reader/shared";
import { normalizedText, offsetOfElement } from "../text-offsets";
import type { FoliateBook, FoliateSection, FoliateTocItem } from "./foliate-types";

export type FlatTocItem = { label: string; href: string; depth: number };

const clean = (s: string | undefined | null) => (s ?? "").replace(/\s+/g, " ").trim();

/** Depth-first flattening of foliate's nested TOC (depth 0 = top level). */
export function flattenToc(items: FoliateTocItem[] | undefined, depth = 0): FlatTocItem[] {
  const out: FlatTocItem[] = [];
  for (const item of items ?? []) {
    if (item.href) out.push({ label: clean(item.label), href: item.href, depth });
    if (item.subitems?.length) out.push(...flattenToc(item.subitems, depth + 1));
  }
  return out;
}

function sectionIndexOfHref(book: FoliateBook, href: string): number {
  try {
    const resolved = book.resolveHref(href);
    if (resolved && resolved.index >= 0) return resolved.index;
  } catch {
    // fall through to a plain path comparison
  }
  const path = href.split("#")[0];
  return book.sections.findIndex((s) => s.id === path);
}

function fragmentOf(href: string): string | undefined {
  const i = href.indexOf("#");
  if (i === -1 || i === href.length - 1) return undefined;
  const raw = href.slice(i + 1);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * The section's document as foliate will render it. At render time foliate's loader
 * re-parses XHTML as text/html when it has a parsererror or no namespace
 * (`loadReplaced` in epub.js); `createDocument()` has no such fallback, so mirror it
 * here, or the page map would count the parser-error document's text.
 */
export async function sectionDocument(book: FoliateBook, section: FoliateSection): Promise<Document> {
  const doc = await section.createDocument();
  const isXhtml = doc.contentType === "application/xhtml+xml";
  const broken = doc.getElementsByTagName("parsererror").length > 0 || !doc.documentElement?.namespaceURI;
  if (!isXhtml || !broken || !book.loadText) return doc;
  const raw = await book.loadText(section.id);
  return raw ? new DOMParser().parseFromString(raw, "text/html") : doc;
}

function firstHeading(doc: Document): string {
  for (const el of Array.from(doc.querySelectorAll("h1, h2, h3, h4, h5, h6"))) {
    const text = clean(el.textContent);
    if (text) return text;
  }
  return "";
}

/**
 * Computes the virtual page map once at import (spec §6): each spine section's
 * visible-text length, and each TOC entry's absolute char offset. An empty or
 * unresolvable TOC falls back to one entry per spine section, labelled with the
 * section's first heading or "Section N".
 */
export async function buildPageMap(book: FoliateBook): Promise<PageMap> {
  const flat = flattenToc(book.toc)
    .map((item) => ({ ...item, index: sectionIndexOfHref(book, item.href) }))
    .filter((item) => item.index >= 0);

  const sections: PageMapSection[] = [];
  // Filled per section, but indexed by TOC position so the book's order is kept.
  const toc = new Array<TocEntry>(flat.length);
  const fallback: TocEntry[] = [];
  let firstChar = 0;

  for (const [i, section] of book.sections.entries()) {
    const doc = await sectionDocument(book, section);
    const charCount = normalizedText(doc).length;
    sections.push({ href: section.id, charCount, firstChar });

    flat.forEach((item, n) => {
      if (item.index !== i) return;
      const fragment = fragmentOf(item.href);
      const local = fragment ? (offsetOfElement(doc, fragment) ?? 0) : 0;
      toc[n] = { label: item.label || `Section ${i + 1}`, href: item.href, depth: item.depth, charOffset: firstChar + local };
    });
    fallback.push({ label: firstHeading(doc) || `Section ${i + 1}`, href: section.id, depth: 0, charOffset: firstChar });

    firstChar += charCount;
  }

  return { version: PAGE_MAP_VERSION, pageSize: PAGE_SIZE, totalChars: firstChar, sections, toc: flat.length ? toc : fallback };
}
