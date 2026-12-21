# Phase 1: Local Web Reader Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Next.js web app where the owner imports EPUBs into a browser-local library and reads them paginated. Features:
- arrows, 1/2 pages, text size, themes, fonts
- a sidebar with chapters (virtual page numbers), search, highlights and bookmarks
- an Instant Copy / Instant Highlight select mode

**Architecture:**
- A pnpm monorepo. Data types and pure logic (virtual pages, highlight overlap rules) live in `packages/shared`.
- `apps/web` wraps foliate-js behind a `Reader` interface (the only module that imports foliate-js). It also stores everything in IndexedDB behind a `LibraryStore` interface (Dexie), so Phase 2 can swap in an API store without touching the UI.

**Tech Stack:**
- pnpm workspaces
- Next.js (latest stable, App Router), React, TypeScript (strict)
- Tailwind CSS + shadcn/ui, next-themes, zustand (persisted settings)
- Dexie, foliate-js (git submodule, pinned commit)
- Vitest (+ jsdom, fake-indexeddb), Playwright

**Spec:** `docs/superpowers/specs/2026-12-17-reader-web-design.md`. Read §3, §3.1, §6, §7 and §10 before starting. Phase 2 items (API, auth, demo, landing page, Docker, CI) are **not** in this plan.

## Global Constraints

**Process:**
- Owner rule: **confirm with the owner before the first `git commit`**. Once they approve, the per-task commit steps below can run without asking again.
- Run this plan in a **fresh Claude Code session** (Anthropic's current guidance: spec → new session → build). Run `/clear` between tasks if executing natively.
- Every task ends with **evidence**: the command output, and for UI tasks a Playwright screenshot saved to `apps/web/e2e/__screenshots__/` and looked at. Don't claim a task is done without it.

**Imports and IDs:**
- foliate-js is imported **only** inside `apps/web/src/lib/reader/foliate/`.
- IDs are `crypto.randomUUID()`, generated on the client.
- Deletes are soft: set `deletedAt` (ISO string). Every list query filters out soft-deleted rows.
- Timestamps are ISO 8601 strings: `createdAt`, `updatedAt`.

**Positions and pages:**
- EPUB positions are **never** stored as page numbers. They're stored as a `Locator` (spec §6) plus absolute character offsets.
- Virtual page size is **1,500 characters of visible text, whitespace collapsed**. `PAGE_MAP_VERSION = 1`.

**Limits and defaults:**
- Upload limit: **100 MB per EPUB**. Formats: **EPUB only**.
- Reader settings are **global per device**, persisted in localStorage key `reader-settings-v1`. Defaults:
  - `pages: 2`, `textSize: 100` (range 70–200, step 10)
  - `font: "publisher"`, `theme: "system"`
  - `selectMode: "highlight"`
  - `sidebarOpen: true`, `sidebarPinned: true`
- Fonts: `publisher`, `literata`, `georgia`, `inter`, `atkinson`. Self-hosted, no runtime requests to Google.
- Themes: `light` (warm paper), `dark`, `system`. No sepia.
- One highlight color, tuned per theme: light `#fbe7a1` (`darken` blend), dark `#5a4a1f` (`lighten` blend), both at opacity 1. The highlight tints only the background; the text keeps its colour.

**UI:**
- UI copy is in English.
- Two-page layout only when the reading area is ≥ 900 px wide.
- Below 768 px viewport width: one page, and the sidebar is a slide-over.
- Not built: a drawing tool, a ≡ menu in the sidebar, a selection popover, notes on highlights, multiple highlight colors.

## Review Focus

The inputs most likely to bite a real user that no feature test would otherwise exercise. Each has a test in the owning task.

1. **Bad files:** a non-EPUB renamed `.epub`, a corrupt zip, a file over 100 MB, or a DRM-encrypted EPUB. Expected: a clear error toast and an untouched library (Task 6).
2. **Highlights after layout changes:** highlights must still appear on the same words after changing text size, font, 1↔2 pages, and after a reload (Task 10).
3. **Sparse metadata:** no cover, no author, an empty TOC, nested TOC entries, or TOC hrefs with `#fragment`. Expected: a placeholder cover, "Unknown author", the chapter list falling back to spine items, and no crash (Tasks 5 and 9).
4. **Odd selections:** a whitespace-only selection, a selection ending exactly on a highlight boundary, or a denied clipboard permission in Copy mode. Expected: no highlight or no-op for whitespace, adjacency not counted as overlap, and an error toast "Couldn't copy" (Tasks 3 and 10).
5. **Storage unavailable:** IndexedDB blocked (e.g. Firefox private mode) or quota exceeded on import. Expected: a visible error, never a silent failure (Tasks 4 and 6).

---

## File Structure

```
reader-web/
├── CLAUDE.md                          # commands + gotchas (≤ 60 lines)
├── package.json, pnpm-workspace.yaml, .gitignore, .gitmodules
├── packages/shared/src/
│   ├── types.ts                       # Book, PageMap, Locator, Highlight, Bookmark, ReadingProgress, ReaderSettings
│   ├── pages.ts (+ .test.ts)          # virtual page math
│   └── highlights.ts (+ .test.ts)     # §3.1 overlap rules
└── apps/web/
    ├── vendor/foliate-js/             # git submodule (pinned)
    ├── public/fonts/                  # literata, inter, atkinson woff2 (+ OFL licenses)
    ├── src/app/                       # page.tsx (library), read/[bookId]/page.tsx, layout.tsx
    ├── src/lib/store/                 # library-store.ts (interface), local-store.ts (+ test)
    ├── src/lib/reader/                # reader.ts (interface), text-offsets.ts (+ test), import-book.ts
    │   └── foliate/                   # foliate-reader.ts, page-map.ts
    ├── src/lib/settings.ts            # zustand persisted ReaderSettings
    ├── src/components/library/        # LibraryGrid, ImportDropzone, BookCard
    ├── src/components/reader/         # ReaderView, TopBar, Footer, SelectModeMenu, AppearanceMenu
    ├── src/components/sidebar/        # Sidebar, BookHeader, BookInfoDialog, ChapterList, SearchPanel, HighlightList, BookmarkList
    └── e2e/                           # Playwright specs, fixtures/, __screenshots__/
```

---

### Task 1: Monorepo scaffold, tooling, CLAUDE.md

**Files:**
- Create the root `package.json`, `pnpm-workspace.yaml`, `.gitignore`, `CLAUDE.md`
- Create `packages/shared/` (`package.json` with name `@reader/shared`, `tsconfig.json`, `src/index.ts`)
- Create `apps/web/` (create-next-app: TypeScript, App Router, Tailwind, ESLint, `src/` dir), `vitest.config.ts`, `playwright.config.ts`, `e2e/smoke.spec.ts`

**Interfaces:**
- Produces these root scripts:
  - `pnpm dev`
  - `pnpm test` (Vitest in all packages)
  - `pnpm typecheck` (`tsc --noEmit` in all packages)
  - `pnpm lint`
  - `pnpm e2e` (Playwright, starts `next dev` on port 3000)
- `apps/web` depends on `@reader/shared` via `workspace:*`.

- [ ] **Step 1:** `git init` and move the existing `docs/` into the repo root. Scaffold the workspace and the Next.js app, then run `pnpm dlx shadcn@latest init` in `apps/web` (neutral base color, CSS variables).
- [ ] **Step 2:** Add Vitest to both packages: `jsdom` environment for `apps/web`, `node` for `shared`. Add Playwright with Chromium only, `baseURL http://localhost:3000`, and `webServer: pnpm dev`.
- [ ] **Step 3: Write the smoke e2e.** `e2e/smoke.spec.ts`: `page.goto('/')` → expect heading `Library` to be visible. Temporarily make `src/app/page.tsx` render `<h1>Library</h1>`.
- [ ] **Step 4: Write `CLAUDE.md`** (≤ 60 lines):
  - the five commands above
  - "foliate-js only in `src/lib/reader/foliate/`"
  - "never store EPUB positions as page numbers"
  - "spec and plan live in `docs/superpowers/`"
  - "ask the owner before commits unless already approved"
  - "owner is a junior iOS dev: explain why in summaries"
- [ ] **Step 5: Verify.** Run `pnpm typecheck && pnpm lint && pnpm test && pnpm e2e`. Expected: all pass (Vitest reports "no tests" as pass via `--passWithNoTests`), and the smoke spec passes.
- [ ] **Step 6: Commit** (after owner confirmation): `chore: scaffold pnpm monorepo with Next.js, shared package, Vitest, Playwright`.

### Task 2: Shared types and virtual page math

**Files:**
- Create: `packages/shared/src/types.ts`, `packages/shared/src/pages.ts`
- Test: `packages/shared/src/pages.test.ts`

**Interfaces:**
- Produces these types (exported from `@reader/shared`):

```ts
export type ISODate = string;
export type Locator = { href: string; progression?: number; totalProgression?: number; cfi?: string;
  text?: { before?: string; highlight?: string; after?: string }; page?: number };
export type PageMapSection = { href: string; charCount: number; firstChar: number };
export type TocEntry = { label: string; href: string; depth: number; charOffset: number };
export type PageMap = { version: number; pageSize: number; totalChars: number; sections: PageMapSection[]; toc: TocEntry[] };
export type BookMeta = { publisher?: string; language?: string; published?: string; description?: string };
export type Book = { id: string; title: string; author: string; format: "epub"; fileHash: string; fileSize: number;
  meta: BookMeta; pageMap: PageMap; createdAt: ISODate; updatedAt: ISODate; deletedAt?: ISODate };
export type ReadingProgress = { bookId: string; locator: Locator; charOffset: number; updatedAt: ISODate };
export type Bookmark = { id: string; bookId: string; locator: Locator; charOffset: number; label: string;
  createdAt: ISODate; updatedAt: ISODate; deletedAt?: ISODate };
export type Span = { start: number; end: number }; // absolute char offsets, end exclusive
export type Highlight = { id: string; bookId: string; locator: Locator; span: Span; text: string;
  createdAt: ISODate; updatedAt: ISODate; deletedAt?: ISODate };
export type FontId = "publisher" | "literata" | "georgia" | "inter" | "atkinson";
export type ReaderSettings = { pages: 1 | 2; textSize: number; font: FontId; theme: "light" | "dark" | "system";
  selectMode: "highlight" | "copy"; sidebarOpen: boolean; sidebarPinned: boolean };
export const PAGE_SIZE = 1500; export const PAGE_MAP_VERSION = 1;
```

- The functions `pageOf()`, `totalPages()`, `absoluteOffset()` and `sectionIndexOf()` from `pages.ts`, with the signatures in Step 1. Their bodies are Step 3.
- **Two additions to spec §6, made here and recorded in the spec's §10 in Step 4:**
  - `Highlight.span`, `Bookmark.charOffset` and `ReadingProgress.charOffset`: absolute offsets that the overlap math and page numbers need.
  - `PageMap.toc`: the TOC with offsets, for chapter page numbers.

- [ ] **Step 1: Write failing tests** for these functions:
  - `pageOf(map: PageMap, charOffset: number): number`
  - `totalPages(map: PageMap): number`
  - `absoluteOffset(map: PageMap, href: string, localOffset: number): number`
  - `sectionIndexOf(map: PageMap, href: string): number`

  The map in the tests is `sections: [{href:"a.xhtml",charCount:2000,firstChar:0},{href:"b.xhtml",charCount:4000,firstChar:2000}]`, `totalChars: 6000`.

```ts
expect(pageOf(map, 0)).toBe(1); expect(pageOf(map, 1499)).toBe(1); expect(pageOf(map, 1500)).toBe(2);
expect(pageOf(map, 5999)).toBe(4); expect(totalPages(map)).toBe(4);
expect(totalPages({...map, totalChars: 0})).toBe(1);           // empty book still has page 1
expect(absoluteOffset(map, "b.xhtml", 10)).toBe(2010);
expect(absoluteOffset(map, "b.xhtml#ch2", 10)).toBe(2010);     // fragment ignored
expect(() => absoluteOffset(map, "zzz.xhtml", 0)).toThrow();
expect(pageOf(map, 99999)).toBe(4);                            // clamps to last page
```

- [ ] **Step 2:** Run `pnpm --filter @reader/shared test`. Expected: FAIL, functions not defined.
- [ ] **Step 3:** Implement `pages.ts`:
  - `pageOf` = `min(floor(clamp(offset, 0, totalChars-1) / pageSize) + 1, totalPages)`
  - `totalPages` = `max(1, ceil(totalChars / pageSize))`
  - hrefs are compared with the `#fragment` stripped
- [ ] **Step 4:** Run the tests. Expected: PASS. Add the §6 additions to the spec's §10 list.
- [ ] **Step 5: Commit:** `feat(shared): data types and virtual page math`.

### Task 3: Highlight overlap rules (spec §3.1)

**Files:**
- Create: `packages/shared/src/highlights.ts`
- Test: `packages/shared/src/highlights.test.ts`

**Interfaces:**
- Produces:

```ts
export type SpanChange = { create: Span[]; update: { id: string; span: Span }[]; remove: string[] };
export function applySelection(existing: { id: string; span: Span }[], selection: Span): SpanChange;
```

- Overlap means `a.start < b.end && b.start < a.end`. Touching (`a.end === b.start`) is **not** overlap.

**The algorithm** (the signature doesn't determine it):

```
hits = existing overlapping selection
if selection.start >= selection.end            → no change
if hits empty                                  → create [selection]
if union(hits) covers selection with no gap    → for each hit h:
     left  = [h.start, selection.start) if h.start < selection.start
     right = [selection.end, h.end)     if h.end   > selection.end
     both  → update h→left, create right   (split)
     one   → update h→that piece
     none  → remove h
else (partial or bridging)                     → merged = [min(sel.start, hits.start), max(sel.end, hits.end)]
     update hit with lowest start → merged; remove the other hits
```

- [ ] **Step 1: Write failing tests**, one per row of §3.1 plus edge cases (`H = {id:"h1", span:{start:10,end:30}}`):

```ts
expect(applySelection([], {start:0,end:5})).toEqual({create:[{start:0,end:5}],update:[],remove:[]});
// entirely inside → split
expect(applySelection([H], {start:15,end:20})).toEqual({create:[{start:20,end:30}],update:[{id:"h1",span:{start:10,end:15}}],remove:[]});
// exactly the whole highlight → removed
expect(applySelection([H], {start:10,end:30})).toEqual({create:[],update:[],remove:["h1"]});
// prefix → trimmed
expect(applySelection([H], {start:10,end:20}).update).toEqual([{id:"h1",span:{start:20,end:30}}]);
// partial overlap → merge
expect(applySelection([H], {start:25,end:40})).toEqual({create:[],update:[{id:"h1",span:{start:10,end:40}}],remove:[]});
// bridging two highlights with plain text between → one merged
const H2 = {id:"h2", span:{start:40,end:50}};
expect(applySelection([H,H2], {start:20,end:45})).toEqual({create:[],update:[{id:"h1",span:{start:10,end:50}}],remove:["h2"]});
// covered by two adjacent highlights with no gap → removal from both
const H3 = {id:"h3", span:{start:30,end:40}};
expect(applySelection([H,H3], {start:25,end:35})).toEqual({create:[],update:[{id:"h1",span:{start:10,end:25}},{id:"h3",span:{start:35,end:40}}],remove:[]});
// touching is not overlap → new highlight
expect(applySelection([H], {start:30,end:35}).create).toEqual([{start:30,end:35}]);
// empty selection → no change
expect(applySelection([H], {start:12,end:12})).toEqual({create:[],update:[],remove:[]});
```

- [ ] **Step 2:** Run `pnpm --filter @reader/shared test`. Expected: FAIL.
- [ ] **Step 3:** Implement `applySelection` exactly as specified above. It's a pure function with no dates or IDs, which the caller adds.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(shared): highlight split/merge rules`.

### Task 4: LibraryStore interface and Dexie LocalStore

**Files:**
- Create: `apps/web/src/lib/store/library-store.ts`, `apps/web/src/lib/store/local-store.ts`
- Test: `apps/web/src/lib/store/local-store.test.ts` (uses `fake-indexeddb/auto`)

**Interfaces:**
- Produces:

```ts
export class StorageUnavailableError extends Error {}
export class StorageQuotaError extends Error {}
export interface LibraryStore {
  listBooks(): Promise<Book[]>;                                  // non-deleted, newest first
  getBook(id: string): Promise<Book | undefined>;
  findBookByHash(hash: string): Promise<Book | undefined>;       // non-deleted only
  putBook(book: Book, file: Blob, cover?: Blob): Promise<void>;
  getBookFile(id: string): Promise<Blob | undefined>;
  getCover(id: string): Promise<Blob | undefined>;
  deleteBook(id: string): Promise<void>;                         // soft-deletes book + its bookmarks/highlights, drops file blob
  getProgress(bookId: string): Promise<ReadingProgress | undefined>;
  putProgress(p: ReadingProgress): Promise<void>;
  listBookmarks(bookId: string): Promise<Bookmark[]>;            // sorted by charOffset
  putBookmark(b: Bookmark): Promise<void>;
  deleteBookmark(id: string): Promise<void>;
  listHighlights(bookId: string): Promise<Highlight[]>;          // sorted by span.start
  applyHighlightChanges(bookId: string, upserts: Highlight[], removeIds: string[]): Promise<void>; // one transaction
}
export function createLocalStore(dbName?: string): LibraryStore; // default "reader"
```

- Dexie schema v1:
  - `books: "id, &fileHash"`
  - `files: "bookId"`
  - `covers: "bookId"`
  - `progress: "bookId"`
  - `bookmarks: "id, bookId"`
  - `highlights: "id, bookId"`
- Note: `&fileHash` must allow re-adding a soft-deleted book. Hard-delete the old soft-deleted row with the same hash inside `putBook`.

- [ ] **Step 1: Write failing tests.** Each uses a fresh `dbName`:
  - `putBook` then `listBooks`, `getBookFile` and `getCover` round-trip (compare `await blob.text()`).
  - `findBookByHash` finds a live book and ignores a soft-deleted one. Re-adding the same hash after delete succeeds.
  - `deleteBook` hides the book, its bookmarks and its highlights, and `getBookFile` returns `undefined`.
  - `applyHighlightChanges` upserts and soft-removes in one call. `listHighlights` is sorted by `span.start` and excludes removed ones.
  - `listBookmarks` is sorted by `charOffset`.
  - **Review Focus 5:** when `indexedDB` is undefined (delete `globalThis.indexedDB` in the test), any call rejects with `StorageUnavailableError`. When a Dexie `QuotaExceededError` is thrown (mock `table.put`), it rejects with `StorageQuotaError`.
- [ ] **Step 2:** Run `pnpm --filter web test local-store`. Expected: FAIL.
- [ ] **Step 3:** Implement `local-store.ts` with Dexie. Map errors to the two error classes.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(web): LibraryStore interface and Dexie local store`.

### Task 5: foliate-js wrapper, text offsets, page map, book import

**Files:**
- Create:
  - `apps/web/vendor/foliate-js` (`git submodule add https://github.com/johnfactotum/foliate-js`, then check out the latest commit on `main` and record its SHA in `CLAUDE.md`)
  - `apps/web/src/lib/reader/reader.ts`, `apps/web/src/lib/reader/text-offsets.ts`
  - `apps/web/src/lib/reader/foliate/foliate-reader.ts`, `apps/web/src/lib/reader/foliate/page-map.ts`
  - `apps/web/src/lib/reader/import-book.ts`
- Fixtures: `apps/web/e2e/fixtures/`
  - `pride-and-prejudice.epub`: Project Gutenberg #1342, EPUB3, no images
  - `alice.epub`: Gutenberg #11, which has a cover
  - `no-meta.epub`: hand-built minimal EPUB with no cover, no author, an empty nav, and 2 spine items. Generated by `e2e/fixtures/make-no-meta.ts` using `jszip`.
  - `not-an-epub.epub`: a text file
  - `corrupt.epub`: the first 1 KB of a real EPUB
  - `drm.epub`: minimal EPUB containing `META-INF/encryption.xml`
- Test: `apps/web/src/lib/reader/text-offsets.test.ts`, `apps/web/e2e/import.spec.ts` (Task 6 uses it)

**Interfaces:**
- Produces `text-offsets.ts`. This is the single definition of "visible text": text nodes under `body`, excluding `script` and `style`, with whitespace runs collapsed to one space across node boundaries and leading whitespace dropped.

```ts
export function normalizedText(doc: Document): string;
export function offsetOfPoint(doc: Document, node: Node, offset: number): number;   // local offset in normalizedText
export function rangeFromOffsets(doc: Document, start: number, end: number): Range;
export function offsetOfElement(doc: Document, id: string): number | undefined;    // for TOC #fragments
```

- Produces `reader.ts` (UI depends only on this):

```ts
export type BookInfo = { title: string; author: string; meta: BookMeta; toc: TocItemRaw[]; sectionHrefs: string[] };
export type TocItemRaw = { label: string; href: string; depth: number };
export type RelocateEvent = { locator: Locator; charOffset: number; tocHref?: string };
export type SelectionEvent = { span: Span; text: string; locator: Locator };   // already trimmed; empty text → not emitted
export type SearchOptions = { matchCase: boolean; wholeWords: boolean };
export type SearchMatch = { cfi: string; before: string; match: string; after: string };
export type SearchGroup = { label: string; href: string; matches: SearchMatch[] };
export type Appearance = { theme: "light" | "dark"; font: FontId };
export interface Reader {
  mount(el: HTMLElement): void;
  open(file: Blob, pageMap: PageMap): Promise<BookInfo>;
  close(): void;
  goTo(target: Locator | { charOffset: number } | { href: string } | { cfi: string }): Promise<void>;
  next(): Promise<void>; prev(): Promise<void>;
  setLayout(o: { pages: 1 | 2; textSize: number }): void;
  setAppearance(a: Appearance): void;
  setHighlights(hs: Highlight[]): void;            // replaces all drawn highlights
  clearSelection(): void;
  search(q: string, o: SearchOptions): AsyncIterable<SearchGroup>;
  clearSearch(): void;
  flash(cfi: string): void;                         // ~1.2 s emphasis on a match
  on(e: "relocate", h: (e: RelocateEvent) => void): () => void;
  on(e: "selection", h: (e: SelectionEvent) => void): () => void;
}
export function createReader(): Promise<Reader>;   // dynamic-imports the foliate implementation (client only)
```

- Produces `import-book.ts`:

```ts
export class ImportError extends Error { constructor(public reason: "not-epub" | "corrupt" | "too-large" | "drm", msg: string) }
export async function parseEpub(file: File): Promise<{ book: Book; cover?: Blob }>;  // computes fileHash (SHA-256 hex), pageMap, metadata
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
```

**Notes for the implementer:**
- **Verify foliate-js names against the pinned commit's `README.md` and `view.js`.** At the time of writing, these were:
  - `<foliate-view>` with `open(file)`, `goTo`, `next`/`prev`, `addAnnotation`/`deleteAnnotation`, and the `search({query, matchCase, matchWholeWords})` async generator
  - `renderer.setStyles(css)`, and the `flow` / `max-column-count` attributes
  - the events `relocate`, `load`, `draw-annotation` and `create-overlay`
  - `Overlayer.highlight` from `overlayer.js`
  - `makeBook(file)` for parsing without a view
- **Page map:** `buildPageMap(book)` in `page-map.ts`.
  - For each spine section, `createDocument()` → `normalizedText().length` gives `charCount`.
  - TOC entries are flattened depth-first. `charOffset` = section `firstChar` + `offsetOfElement` for the `#fragment`, or 0.
  - **Empty TOC** → one entry per spine section, labelled with the document's first heading or `Section N`.
- **Selections:** for `SelectionEvent`, compute the span with `offsetOfPoint` on the range ends, trim leading and trailing whitespace from the span, and don't emit anything if the trimmed text is empty (Review Focus 4).
- **Appearance and fonts in the iframe:** `setAppearance` and `setLayout` inject CSS with `renderer.setStyles`:
  - `font-size: textSize%`
  - theme colors
  - `@font-face` rules pointing at absolute `/fonts/*.woff2` URLs
  - a `font-family !important` on `body, p, li` unless the font is `publisher`

  Two pages is `max-column-count=2`, one page is `1`.
- **Metadata normalization:** `author` may be a string, an object or an array. Join names with ", ", default `"Unknown author"`. Default title = the file name without `.epub`.
- **DRM:** `META-INF/encryption.xml` present → `ImportError("drm")`. Not a zip → `not-epub`. A zip but foliate fails to parse → `corrupt`. Size > `MAX_UPLOAD_BYTES` → `too-large`, checked before reading.

- [ ] **Step 1: Write failing unit tests** in `text-offsets.test.ts` (jsdom). Doc body `<p>Hello   <b>brave</b>\n new</p><p>world</p><script>x</script>`:

```ts
expect(normalizedText(doc)).toBe("Hello brave new world");
expect(offsetOfPoint(doc, bTextNode, 0)).toBe(6);                // "brave" starts at 6
const r = rangeFromOffsets(doc, 6, 11); expect(r.toString()).toBe("brave");
expect(offsetOfPoint(doc, r.endContainer, r.endOffset)).toBe(11); // round-trip
expect(offsetOfElement(doc, "missing")).toBeUndefined();
```

- [ ] **Step 2:** Run `pnpm --filter web test text-offsets`. Expected: FAIL.
- [ ] **Step 3:** Implement `text-offsets.ts`, then `reader.ts`, `foliate-reader.ts`, `page-map.ts` and `import-book.ts` against the interfaces above.
- [ ] **Step 4:** Run `pnpm --filter web test`. Expected: PASS. Run `pnpm typecheck`. Expected: clean.
- [ ] **Step 5: Commit:** `feat(web): foliate-js reader wrapper, text offsets, page map, EPUB import`.

### Task 6: Library screen (import, grid, delete)

**Files:**
- Create:
  - `apps/web/src/lib/store/store-context.tsx`: a React context providing a `LibraryStore` (LocalStore for now)
  - `apps/web/src/components/library/{LibraryGrid,BookCard,ImportDropzone}.tsx`
  - shadcn `sonner` (toasts), `button`, `alert-dialog`, `dropdown-menu`
- Modify: `apps/web/src/app/page.tsx`, `apps/web/src/app/layout.tsx` (Toaster, store provider)
- Test: `apps/web/e2e/import.spec.ts`

**Interfaces:**
- Consumes: `parseEpub`, `ImportError`, `LibraryStore`.
- Produces: `useLibraryStore(): LibraryStore` and the route `/read/[bookId]`, which a card links to.

**Behavior:**
- **Header:** "Library" plus an "Add book" button (file picker, `accept=".epub,application/epub+zip"`, multiple). The whole page is a drop zone, and dropping shows an overlay "Drop EPUB to add".
- **Cards:** cover (or a placeholder showing the title in serif on a muted background), title, author, a progress bar plus `%` (from `ReadingProgress.charOffset / totalChars`), and a "⋯" menu with Delete, which asks for confirmation.
- **Duplicates:** dropping the same file again shows the toast "Already in your library" and doesn't create a second card.
- **Toast copy for import errors:**
  - not-epub: "That file isn't an EPUB."
  - corrupt: "This EPUB seems to be damaged."
  - too-large: "Books up to 100 MB are supported."
  - drm: "This book is DRM-protected and can't be opened."
  - StorageUnavailableError: "Your browser is blocking storage, so books can't be saved (private mode?)."
  - StorageQuotaError: "Not enough browser storage to add this book."
- **Empty state:** "Your library is empty. Drop an EPUB here or click Add book."

- [ ] **Step 1: Write failing e2e tests** in `import.spec.ts`:
  - Importing `pride-and-prejudice.epub` via `setInputFiles` shows a card with "Pride and Prejudice" and "Jane Austen".
  - Importing it again shows the toast "Already in your library", and the card count stays 1.
  - `no-meta.epub` shows "Unknown author" and a placeholder cover (Review Focus 3).
  - **Review Focus 1:** each of `not-an-epub.epub`, `corrupt.epub` and `drm.epub` shows its exact toast and the card count stays unchanged. For too-large, a unit test in `import-book.test.ts` with a fake `File` of size `MAX_UPLOAD_BYTES + 1` expects `ImportError` with reason `"too-large"`.
  - Delete → confirm removes the card. After a reload, it's still gone.
  - Screenshot: `__screenshots__/library.png`.
- [ ] **Step 2:** Run `pnpm e2e import`. Expected: FAIL.
- [ ] **Step 3:** Implement the components and wire up the page.
- [ ] **Step 4:** Run `pnpm e2e import && pnpm --filter web test`. Expected: PASS. Open `library.png` and check that the grid matches the spec's "simple, warm paper" look.
- [ ] **Step 5: Commit:** `feat(web): library with EPUB import, dedupe, errors, delete`.

### Task 7: Reader core (pages, arrows, footer, resume, layout settings)

**Files:**
- Create:
  - `apps/web/src/lib/settings.ts` (zustand `persist`, key `reader-settings-v1`, defaults from Global Constraints)
  - `apps/web/src/app/read/[bookId]/page.tsx`
  - `apps/web/src/components/reader/{ReaderView,TopBar,Footer,LayoutControls}.tsx`
- Test: `apps/web/e2e/reader.spec.ts`

**Interfaces:**
- Consumes: `createReader`, `Reader`, `pageOf`, `totalPages`, `LibraryStore`.
- Produces: `useReaderSettings()` (returns `ReaderSettings & { set(p: Partial<ReaderSettings>): void }`). `ReaderView` exposes the active `Reader` and the current `RelocateEvent` through a `ReaderContext`, which Tasks 9–12 consume.

**Behavior:**
- **Top bar, left to right:**
  - ☰ (toggles the sidebar; placeholder until Task 9), "← Library", book title
  - an icon group (bookmark and select-mode slots, filled in Tasks 10–11)
  - the 1 page / 2 pages segmented control
  - the A− `{textSize}%` A+ control
  - Aa (Task 8)
- **Arrows:** on-screen ‹ › at the page edges, plus the keys ←, →, PageUp and PageDown. Keys are ignored while focus is in an input.
- **Footer:** `p. {pageOf} of {totalPages} · {current toc label}`.
- **Resume:** on every `relocate`, debounce 500 ms, then `putProgress`. On open, `goTo(progress.locator)`, or the start if there's no saved progress.
- **Layout:** two pages only if the reading area is ≥ 900 px, otherwise forced to one page (the control stays as set, but the effective layout is 1).

- [ ] **Step 1: Write failing e2e tests** in `reader.spec.ts`. Start each test by importing `pride-and-prejudice.epub` and opening it.
  - The footer starts at `p. 1 of N`. Pressing → several times increases the page. Clicking ‹ decreases it.
  - Pressing → three times, then reloading, restores the same footer page (resume).
  - Clicking `1 page` shows a single column. Use the `max-column-count` attribute on the renderer, which the test reads via `page.evaluate`.
  - A+ twice shows `120%`, and the footer's total `N` is **unchanged** (virtual pages are stable).
  - Settings survive a reload.
  - At a viewport of 700 px, the layout is always one page.
  - Screenshot: `reader-core.png`.
- [ ] **Step 2:** Run `pnpm e2e reader`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `pnpm e2e reader`. Expected: PASS. Look at the screenshot.
- [ ] **Step 5: Commit:** `feat(web): paginated reader with arrows, footer, resume, layout controls`.

### Task 8: Themes and fonts (Aa menu)

**Files:**
- Create:
  - `apps/web/public/fonts/`: woff2 files for Literata, Inter and Atkinson Hyperlegible (regular, italic, bold), copied from `@fontsource/*` packages via `scripts/copy-fonts.mjs` (run on `postinstall`), plus their OFL license files
  - `apps/web/src/app/fonts.css` (`@font-face` rules)
  - `apps/web/src/components/reader/AppearanceMenu.tsx`
- Modify: `layout.tsx` (next-themes `ThemeProvider attribute="class" defaultTheme="system"`), `ReaderView.tsx` (calls `reader.setAppearance`)
- Test: `apps/web/e2e/appearance.spec.ts`

**Interfaces:**
- Consumes: `Reader.setAppearance`, `useReaderSettings`.

**Deviation from spec §10, recorded in the spec in Step 4:** fonts are self-hosted from `/public/fonts` instead of through `next/font`. The book's iframe needs plain font URLs, and `next/font` doesn't expose them. It still never contacts Google at runtime.

**Behavior:**
- Aa opens a dropdown:
  - **Font:** a list of 5 entries, each shown in its own typeface, with a check mark on the active one
  - **Theme:** Light / Dark / System
- Light = warm paper (`#fbf8f3` background, `#2b2622` text). Dark = `#1f1f1f` background, `#e8e6e3` text.
- The app UI and the book iframe follow the theme together. With `system`, the effective theme comes from `resolvedTheme`.

- [ ] **Step 1: Write failing e2e tests:**
  - Choosing Dark makes `html` have the class `dark`, and the iframe body's computed `background-color` is `rgb(31, 31, 31)`.
  - Choosing Literata makes the iframe `p` computed `font-family` contain `Literata`. `document.fonts.check('16px Literata')` inside the iframe is true.
  - Choosing System with `page.emulateMedia({ colorScheme: 'dark' })` gives a dark iframe background.
  - Both choices survive a reload.
  - A network listener asserts **no** requests to `fonts.googleapis.com` or `fonts.gstatic.com`.
  - Screenshots: `reader-dark.png`, `reader-literata.png`.
- [ ] **Step 2:** Run `pnpm e2e appearance`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `pnpm e2e appearance`. Expected: PASS. Review the screenshots. Add the font deviation to the spec's §10.
- [ ] **Step 5: Commit:** `feat(web): light/dark/system themes and reading fonts`.

### Task 9: Sidebar (header, info dialog, chapters with pages, pin, tabs)

**Files:**
- Create: `apps/web/src/components/sidebar/{Sidebar,BookHeader,BookInfoDialog,ChapterList,SidebarTabs}.tsx`
- Modify: `ReaderView.tsx` (layout), `TopBar.tsx` (☰ toggles `sidebarOpen`)
- Test: `apps/web/e2e/sidebar.spec.ts`

**Interfaces:**
- Consumes: `ReaderContext`, `Book.pageMap.toc`, `pageOf`, `useReaderSettings`, `LibraryStore.getCover`.
- Produces: `SidebarTabs` with tab ids `"chapters" | "highlights" | "bookmarks"`, and a `searchOpen` flag. Tasks 10–12 fill the `highlights` and `bookmarks` panels and the search panel.

**Behavior (matches the owner's reference screenshot; spec §3):**
- **Top row:**
  - left: the sidebar-toggle icon (sets `sidebarOpen=false`)
  - right: the search icon (shaded while active; Task 12) and the pin icon (shaded when pinned)
  - no ≡ icon
- **Header:** cover thumbnail (38×54), **title** (bold), author (muted), and an ⓘ button that opens `BookInfoDialog`. The dialog shows: cover, title, author, then rows for Publisher, Language, Published, Added, File size (human readable, e.g. "740 KB"), and the description. Rows with missing values are hidden.
- **Chapter list:**
  - Each `toc` entry shows its label, indented by `depth × 12px`, with `pageOf(entry.charOffset)` right-aligned and muted. Long labels wrap.
  - A **"Current position"** row (book icon, shaded) is inserted after the last entry with `charOffset ≤ current charOffset`, showing the current page.
  - The list scrolls that row into view on open and on relocate. Clicking an entry runs `goTo({ charOffset })`.
- **Bottom tabs:** list / pencil / bookmark icons, with the active tab shaded.
- **Pinned:**
  - Pinned (default): the sidebar sits beside the page (width 280 px), and the reading area shrinks.
  - Unpinned: it overlays the page with a backdrop and closes after any jump.
  - Below 768 px, it's always an overlay.

- [ ] **Step 1: Write failing e2e tests:**
  - The sidebar is visible by default and shows "Pride and Prejudice" / "Jane Austen".
  - ⓘ opens a dialog containing "Language".
  - The chapter list contains "Chapter 1" with a numeric page. The "Current position" row appears.
  - After clicking "Chapter 3", the footer label contains "Chapter 3", and "Current position" sits right after "Chapter 3".
  - Unpin, then click a chapter: the sidebar closes.
  - Hide via the toggle, then reload: it stays hidden.
  - `no-meta.epub` shows fallback entries "Section 1" and "Section 2" (or the heading text) without crashing (Review Focus 3).
  - Screenshots: `sidebar-chapters.png`, `sidebar-info.png`.
- [ ] **Step 2:** Run `pnpm e2e sidebar`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `pnpm e2e sidebar`. Expected: PASS. Compare the screenshots with the owner's reference (dark panel, muted page numbers, shaded current row).
- [ ] **Step 5: Commit:** `feat(web): sidebar with book header, info dialog, chapters, pin`.

### Task 10: Select mode, Instant Copy / Instant Highlight, highlights tab

**Files:**
- Create:
  - `apps/web/src/components/reader/SelectModeMenu.tsx`
  - `apps/web/src/components/sidebar/HighlightList.tsx`
  - `apps/web/src/lib/reader/use-highlights.ts`
- Modify: `TopBar.tsx`, `ReaderView.tsx`
- Test: `apps/web/e2e/highlights.spec.ts`

**Interfaces:**
- Consumes: `Reader.on("selection")`, `Reader.setHighlights`, `Reader.clearSelection`, `applySelection`, `LibraryStore.applyHighlightChanges` / `listHighlights`.
- Produces: `useHighlights(bookId): { highlights: Highlight[]; applySelection(e: SelectionEvent): Promise<void> }`. Task 11 reuses the icon-button style from `SelectModeMenu`.

**Behavior:**
- **Select-mode button:** outline icon (copy icon or highlighter icon, matching the current mode). It opens a rounded dropdown with **Instant Copy** and **Instant Highlight**, each with an icon, and the active item has a filled row background (owner's reference).
- **On selection in Highlight mode:**
  - Run `applySelection` over the existing spans.
  - Build the `Highlight` records: new ones get a uuid and timestamps, updated ones get a new `updatedAt`. Recompute `locator` (cfi) and `text` from `rangeFromOffsets` within the section.
  - Persist, `setHighlights`, then `clearSelection`.
- **On selection in Copy mode:** `navigator.clipboard.writeText(text)`, then the toast "Copied". On rejection, the toast "Couldn't copy" (Review Focus 4). Then `clearSelection`.
- **Highlights tab:** cards with the snippet (up to 140 characters), "Chapter label · p. N", sorted by position. Clicking a card runs `goTo({ cfi })`.

- [ ] **Step 1: Write failing e2e tests.** Drive selection with `page.evaluate` inside the iframe: build a Range over a known phrase, then dispatch `selectionchange` and `pointerup`.
  - Highlight mode: select "truth universally acknowledged". A highlight overlay appears, and the Highlights tab lists that text with `p. 1`.
  - Select "universally" again: the highlights tab now has two entries, "truth" and "acknowledged" (split).
  - Select from "acknowledged" through the next 3 words: one merged entry.
  - **Review Focus 2:** change to 120% text, Literata and one page, then reload. The overlay still covers the same words (assert via `Reader`'s drawn annotation CFIs, resolved to `range.toString()`).
  - Copy mode: `context.grantPermissions(['clipboard-read','clipboard-write'])`. Selecting a phrase shows the toast "Copied", the clipboard text equals the phrase, and no new highlight appears.
  - With clipboard permission denied (override `navigator.clipboard.writeText` to reject), the toast is "Couldn't copy".
  - A whitespace-only selection creates no highlight.
  - Screenshots: `select-menu.png`, `highlights-tab.png`.
- [ ] **Step 2:** Run `pnpm e2e highlights`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `pnpm e2e highlights`. Expected: PASS. Review the screenshots against the reference menu.
- [ ] **Step 5: Commit:** `feat(web): instant copy/highlight select mode with split/merge highlights`.

### Task 11: Bookmarks

**Files:**
- Create: `apps/web/src/components/reader/BookmarkButton.tsx`, `apps/web/src/components/sidebar/BookmarkList.tsx`
- Modify: `TopBar.tsx` (bookmark button directly **left** of the select-mode button, as in the reference)
- Test: `apps/web/e2e/bookmarks.spec.ts`

**Interfaces:**
- Consumes: the current `RelocateEvent` from `ReaderContext`, `LibraryStore.putBookmark` / `deleteBookmark` / `listBookmarks`, `pageOf`.

**Behavior:**
- A page counts as bookmarked when a bookmark's `charOffset` falls in the current visible range (from the relocate start up to the next page's start; use `[charOffset, charOffset + PAGE_SIZE)` if the end isn't exposed).
- The icon is an outline normally and filled when the page is bookmarked. Clicking it toggles: create with `label` = `"{toc label} — {first 60 chars of page text}"`, or delete.
- **Bookmarks tab:** entries show the chapter, `p. N`, a snippet, and a trailing × that removes the bookmark. Clicking an entry jumps there.

- [ ] **Step 1: Write failing e2e tests:**
  - Go to p. 3 and click bookmark: the icon is filled, and the tab shows one entry with `p. 3`.
  - Press → until a later page, then click the entry: the footer is back at p. 3.
  - Click × on the entry: the list is empty and the icon is an outline on p. 3.
  - The bookmark survives a reload.
  - Screenshot: `bookmarks-tab.png`.
- [ ] **Step 2:** Run `pnpm e2e bookmarks`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `pnpm e2e bookmarks`. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(web): page bookmarks`.

### Task 12: Search in book

**Files:**
- Create: `apps/web/src/components/sidebar/SearchPanel.tsx`, `apps/web/src/lib/reader/use-search.ts`
- Modify: `Sidebar.tsx` (search icon toggles `searchOpen`)
- Test: `apps/web/e2e/search.spec.ts`

**Interfaces:**
- Consumes: `Reader.search`, `Reader.clearSearch`, `Reader.goTo({cfi})`, `Reader.flash`.
- Produces: `useSearch(reader): { query; setQuery; options; setOptions; groups: SearchGroup[]; running: boolean }`.
  - Debounced at **300 ms**.
  - A new query cancels the previous iteration with an `AbortController` checked between groups.

**Behavior (owner's reference screenshot):**
- **Search field:** under the top row, with a magnifier, input, ⊗ clear, and a ⌄ button that opens the checkboxes **Match case** and **Whole words** (both off).
- **Results:** replace the chapter list.
  - Collapsible headers "▼ {chapter label}", with the match count right-aligned and muted.
  - Rounded cards with `…{before}` **{match}** `{after}…`. The match is bold red: `#e5534b` in dark, `#c93c37` in light.
  - Results stream group by group.
- **Clicking a card:** `goTo({cfi})`, then `flash(cfi)`. The clicked card stays shaded lighter.
- **Leaving search:** clearing or closing search runs `clearSearch()` and returns to the chapter list.
- **No results:** "No matches".

- [ ] **Step 1: Write failing e2e tests:**
  - Typing "Netherfield" shows ≥ 1 group, and the first card contains a bold "Netherfield".
  - Clicking that card puts the footer page on a page that contains the word (assert via the iframe's visible text).
  - Typing "netherfield" with Match case on gives "No matches". With it off, there are results.
  - Typing "the" with Whole words on: no card match is part of a longer word like "there".
  - ⊗ returns to the chapter list.
  - Typing quickly ("N", "Ne", "Net…") triggers only the final query. Count the `Reader.search` calls via a test hook `window.__searchCalls`, exposed only when `NODE_ENV !== "production"`.
  - Screenshot: `search.png`.
- [ ] **Step 2:** Run `pnpm e2e search`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `pnpm e2e search`. Expected: PASS. Compare the screenshot with the reference.
- [ ] **Step 5: Commit:** `feat(web): in-book search with options and grouped results`.

### Task 13: Final verification and review

**Files:**
- Modify: `README.md` (what it is, how to run it, a screenshot), `CLAUDE.md` (any gotchas learned)

- [ ] **Step 1: Full check.** Run `pnpm typecheck && pnpm lint && pnpm test && pnpm e2e`. Expected: all green. Paste the summary lines into the task report.
- [ ] **Step 2: Run `/verify`.** It builds and runs the app and looks at the result. Walk through: import → read → 2 pages → dark mode + Literata → highlight, split, merge → copy → bookmark → search → reload, and confirm everything persisted.
- [ ] **Step 3: Fresh-eyes review** by a reviewer that hasn't seen the implementation (`/code-review` or a reviewer subagent with Read, Grep and Glob only). Fix what it confirms.
- [ ] **Step 4: Spec check.** Tick every Phase 1 bullet in spec §3 and §3.1 against a task, and list anything deferred.
- [ ] **Step 5: Commit:** `docs: README and CLAUDE.md for Phase 1`.
