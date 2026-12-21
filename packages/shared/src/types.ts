export type ISODate = string;

export type Locator = {
  href: string;
  progression?: number;
  totalProgression?: number;
  cfi?: string;
  text?: { before?: string; highlight?: string; after?: string };
  page?: number;
};

export type PageMapSection = { href: string; charCount: number; firstChar: number };
export type TocEntry = { label: string; href: string; depth: number; charOffset: number };
export type PageMap = {
  version: number;
  pageSize: number;
  totalChars: number;
  sections: PageMapSection[];
  toc: TocEntry[];
};

export type BookMeta = {
  publisher?: string;
  language?: string;
  published?: string;
  description?: string;
};

export type Book = {
  id: string;
  title: string;
  author: string;
  format: "epub";
  fileHash: string;
  fileSize: number;
  meta: BookMeta;
  pageMap: PageMap;
  createdAt: ISODate;
  updatedAt: ISODate;
  deletedAt?: ISODate;
};

export type ReadingProgress = {
  bookId: string;
  locator: Locator;
  charOffset: number;
  updatedAt: ISODate;
};

export type Bookmark = {
  id: string;
  bookId: string;
  locator: Locator;
  charOffset: number;
  label: string;
  createdAt: ISODate;
  updatedAt: ISODate;
  deletedAt?: ISODate;
};

/** Absolute char offsets, end exclusive. */
export type Span = { start: number; end: number };

export type Highlight = {
  id: string;
  bookId: string;
  locator: Locator;
  span: Span;
  text: string;
  createdAt: ISODate;
  updatedAt: ISODate;
  deletedAt?: ISODate;
};

export type FontId = "publisher" | "literata" | "georgia" | "inter" | "atkinson";

export type ReaderSettings = {
  pages: 1 | 2;
  textSize: number;
  font: FontId;
  theme: "light" | "dark" | "system";
  selectMode: "highlight" | "copy";
  sidebarOpen: boolean;
  sidebarPinned: boolean;
};

export const PAGE_SIZE = 1500;
export const PAGE_MAP_VERSION = 1;
