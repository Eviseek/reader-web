import type { BookMeta } from "@reader/shared";
import type { Contributor, FoliateBook, LanguageMap } from "./foliate-types";

export const UNKNOWN_AUTHOR = "Unknown author";

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** foliate gives either a string or `{ lang: value }`; take the first value. */
function fromLanguageMap(x: LanguageMap | undefined | null): string {
  if (!x) return "";
  if (typeof x === "string") return clean(x);
  const first = Object.values(x)[0];
  return typeof first === "string" ? clean(first) : "";
}

/** Author-like fields may be a string, an object, or an array of either. */
export function contributorNames(x: Contributor | Contributor[] | undefined): string {
  const list = Array.isArray(x) ? x : x ? [x] : [];
  return list
    .map((c) => (typeof c === "string" ? clean(c) : fromLanguageMap(c?.name)))
    .filter(Boolean)
    .join(", ");
}

const titleFromFileName = (name: string) => name.replace(/\.epub$/i, "").trim() || "Untitled";

export function bookMetadata(
  book: FoliateBook,
  fileName: string,
): { title: string; author: string; meta: BookMeta } {
  const m = book.metadata ?? {};
  const meta: BookMeta = {};
  const publisher = contributorNames(m.publisher);
  if (publisher) meta.publisher = publisher;
  const language = Array.isArray(m.language) ? m.language[0] : m.language;
  if (language) meta.language = language;
  if (m.published) meta.published = m.published;
  if (m.description) meta.description = m.description;
  return {
    title: fromLanguageMap(m.title) || titleFromFileName(fileName),
    author: contributorNames(m.author) || UNKNOWN_AUTHOR,
    meta,
  };
}
