/**
 * Hand-written types for the parts of foliate-js (plain JS, no types) that we use.
 * Checked against the pinned submodule commit (see CLAUDE.md). Only this folder may
 * import foliate-js; keep these types in sync when the submodule is bumped.
 */

export type LanguageMap = string | Record<string, string>;
export type Contributor = string | { name?: LanguageMap; sortAs?: LanguageMap; role?: string[] };

export type FoliateTocItem = { label?: string; href?: string; subitems?: FoliateTocItem[] | null };

export type FoliateSection = {
  /** Path of the section inside the zip, e.g. "OEBPS/ch1.xhtml". Used as Locator.href. */
  id: string;
  load(): Promise<string> | string;
  unload?(): void;
  createDocument(): Promise<Document>;
  size: number;
  linear?: string;
  cfi?: string;
};

export type FoliateMetadata = {
  title?: LanguageMap;
  author?: Contributor | Contributor[];
  /** A single string after foliate's `tidy`, or an array when the OPF lists several. */
  language?: string | string[];
  publisher?: Contributor | Contributor[];
  published?: string;
  description?: string;
};

/** `{ index, anchor }`: anchor(doc) returns an Element, a Range, or a number (fraction). */
export type Resolved = { index: number; anchor: (doc: Document) => Element | Range | number | null };

export interface FoliateBook {
  sections: FoliateSection[];
  toc?: FoliateTocItem[];
  dir?: string;
  metadata?: FoliateMetadata;
  getCover?(): Promise<Blob | null>;
  /** The zip loader's raw-text reader (an instance property of foliate's EPUB class). */
  loadText?(name: string): Promise<string | null> | string | null;
  resolveHref(href: string): Resolved | null;
  resolveCFI(cfi: string): Resolved;
  splitTOCHref(href: string): string[];
  destroy?(): void;
}

export interface FoliateOverlayer {
  add(key: string, range: Range, draw: DrawFn, options?: Record<string, unknown>): void;
  remove(key: string): void;
  /** The key and range drawn under a point in the section document's coordinates, or []. */
  hitTest(p: { x: number; y: number }): [string, Range] | [];
}

export type DrawFn = (rects: DOMRectList, options?: Record<string, unknown>) => SVGElement;

export interface FoliatePaginator extends HTMLElement {
  setStyles(css: string | [string, string]): void;
  getContents(): { index: number; doc: Document; overlayer?: FoliateOverlayer }[];
  goTo(target: { index: number; anchor?: unknown }): Promise<void>;
  destroy(): void;
}

export type SearchExcerpt = { pre: string; match: string; post: string };
export type SearchResult =
  | "done"
  | { progress: number }
  | { label: string; subitems: { cfi: string; excerpt: SearchExcerpt }[] };

export type RelocateDetail = {
  fraction?: number;
  section?: { current: number; total: number };
  tocItem?: { label?: string; href?: string } | null;
  cfi: string;
  range?: Range;
};

export interface FoliateView extends HTMLElement {
  book: FoliateBook;
  renderer: FoliatePaginator;
  open(book: FoliateBook): Promise<void>;
  close(): void;
  goTo(target: string | number): Promise<Resolved | undefined>;
  next(): Promise<void>;
  prev(): Promise<void>;
  deselect(): void;
  getCFI(index: number, range?: Range): string;
  resolveCFI(cfi: string): Resolved;
  addAnnotation(annotation: { value: string }, remove?: boolean): Promise<unknown>;
  deleteAnnotation(annotation: { value: string }): Promise<unknown>;
  search(opts: {
    query: string;
    matchCase?: boolean;
    matchWholeWords?: boolean;
    matchDiacritics?: boolean;
    draw?: DrawFn;
    drawOptions?: Record<string, unknown>;
  }): AsyncGenerator<SearchResult>;
  clearSearch(): void;
}

export type DrawAnnotationDetail = {
  draw: (fn: DrawFn, options?: Record<string, unknown>) => void;
  annotation: { value: string };
  doc: Document;
  range: Range;
};
