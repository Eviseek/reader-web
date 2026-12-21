# Reader: web app + backend design (Phases 1–2)

*Date: 2026-12-17 · Status: approved by owner 2026-12-17 · Working name: "reader-web" (rename freely)*

## 1. Intent

A personal e-book reader, in the spirit of Readable-style online readers but its own product (own name, own look).

It has two purposes, and both count:

1. **A tool for the owner's own reading.** You upload your own EPUBs and read them in the browser with bookmarks, highlights and a chapter overview. Later you read them in native apps, synced.
2. **Fullstack practice and a portfolio piece.** The owner is an iOS developer growing toward fullstack in Czechia. The web stack was chosen to match what Czech fullstack job postings ask for (Dec 2026 sample: React/Next.js + TypeScript, Node/NestJS, PostgreSQL + Prisma, REST, Docker, CI/CD, Tailwind). A public demo lets recruiters try the reader.

## 2. Roadmap (whole project)

| Phase | What | Where |
|---|---|---|
| **1** | Web reader, local only: books and annotations live in the browser | this repo (`apps/web`) |
| **2** | Backend: accounts, books and annotations stored on the server, public demo mode | this repo (`apps/api`) |
| 3 | iOS + macOS app (SwiftUI, one multiplatform target) on top of the Phase 2 API | separate KMP repo |
| 4 | Android app | KMP repo |
| 5 | Sync across devices (conflict handling) | both |
| 6 | More formats (PDF first) | both |

**This document covers Phases 1–2 in full.** Phases 3–6 get their own design later. Phases 1–2 must still make them cheap (see §6, data model).

Repo structure (decided): the KMP project (shared + Android + iOS/macOS) is one repo. The web app and backend are a separate TypeScript monorepo. There's no separate marketing-website repo: the landing page lives in the Next.js app.

## 3. Goals

### Phase 1: web reader (local)
- **Add books:** an EPUB file picker and drag and drop onto the library. The file is stored in the browser (IndexedDB).
- **Library:** a grid of books showing cover, title, author and reading progress (%). Open a book, delete a book. Adding the same file twice doesn't create a duplicate (identified by SHA-256 hash).
- **Reader** (layout approved from mockups):
  - Paginated reading, never one long scroll.
  - **Reading area (#13):** the text uses the full height between the top and bottom bars, with no empty band above or below it (block page margin `0px`).
  - **Page keys:** →, ↓, PageDown and Space turn forward; ←, ↑ and PageUp turn back. No arrows beside the page (buttons come back in the bottom bar).
  - **1 page / 2 pages** toggle. Two pages only when the window is wide enough; narrow windows always show one page.
  - **Text size** control (A− / % / A+). "Zoom" means text size: the text reflows and the page count changes. Browser zoom still works on top.
  - **Sidebar, open by default, can be hidden.** Layout follows the owner's reference screenshot:
    - **Top row:**
      - **left:** sidebar toggle (hides the sidebar)
      - **right:** **search** (shaded while active) and **pin** (shaded while pinned)
      - **No menu (≡) icon.** The owner skipped it.
    - **Pin:**
      - **Pinned (default):** the sidebar sits beside the page, and the page area narrows to fit.
      - **Unpinned:** the sidebar slides over the page and closes itself after you jump somewhere. Re-open it with the toolbar ☰ button.
      - **Unpinned, the bars auto-hide (#8):** the top and bottom bars hide 3 s after the pointer leaves their areas (or 3 s after unpinning). An open overlay sidebar and its backdrop fade out with them; the sidebar stays open in the settings, and the faded backdrop lets clicks through to the page. Their space stays reserved, so the book area doesn't resize. While hidden, only the chapter name (top, centred), the book, the page count `8/500` (lower right) and the bookmark marker show. Moving the pointer into the top or bottom bar area, tapping there, or Tab focus entering a bar brings everything back; moving over the page and page-turn keys don't. The bars stay while the pointer or keyboard focus is in a bar or the overlay sidebar, or a menu or dialog is open. While an overlay sidebar is open, the bars dim with the page (same tint as the backdrop, no bright bands) but stay usable. When they hide, a button the mouse left focused hands focus to the book, so Space turns the page instead of pressing it.
      - The pin state is remembered with the other reader settings.
    - **Search** (owner's reference screenshot):
      - Clicking the search icon shows a **search field** under the top row, with a magnifier, the query, a **clear (⊗)** button and a **chevron (⌄)** button.
      - The chevron opens search options: **Match case** and **Whole words**. Both are off by default (my call).
      - Results replace the chapter list:
        - Grouped under **collapsible chapter headings (▼ Chapter 1)**, with the **match count** right-aligned.
        - Each match is a rounded card showing a **snippet with ellipses** ("…etched out for me. "**Sorry**." He says…") and the matched word in **bold red**.
      - Clicking a card jumps there and briefly flashes the match on the page. The last-clicked card stays shaded lighter.
      - Search starts after a short pause in typing (~300 ms) and streams results chapter by chapter, so big books don't freeze the UI.
      - Clearing the field or closing search returns to the chapter list.
    - **Book header:**
      - Cover thumbnail, **title** (bold) and **author** (muted).
      - An **ⓘ button** that opens a **Book info modal**: cover, title, author, publisher, language, publication date, description (from the EPUB metadata, when present), plus the date added and the file size.
    - **Chapter list (default view):**
      - Each table-of-contents entry with its **page number** right-aligned.
      - Part headings (e.g. "PHASE ONE: ACCEPTANCE") appear in the list like chapters.
      - Long titles wrap.
      - A **"Current position" row** (book icon, shaded background, page number) is inserted between the chapters where you currently are.
      - Clicking a row jumps there. The list auto-scrolls to keep "Current position" visible.
    - **"Go back" pill (#6):** after a jump from the sidebar (chapters, highlights, bookmarks, search) or the page slider, a small pill with **Go back** and a **✕** appears centred at the bottom of the book area, above the bottom bar.
      - **Go back** returns to where you were reading before the jump. After several jumps in a row, it returns to the place before the first one. Going back doesn't offer another Go back, and a jump that fails or doesn't move shows no pill.
      - It disappears after **5 s**, or on ✕. The timer pauses while the pointer is over it or focus is inside it, and starts over when they leave. If focus was inside it when it goes, focus moves to the book area.
      - It is not affected by the bars auto-hiding.
    - **Bottom tab bar** with three icon buttons, the active one shaded:
      - **left:** list icon, for the **chapter list**
      - **middle:** pencil icon, for the **list of highlighted passages** (text snippet + chapter + page; click to jump)
      - **right:** bookmark icon, for the **list of bookmarked pages**, in book order and **grouped under a header per chapter** (#7). Each entry shows `p. N` and a short snippet; the chapter is in the group header, not repeated per entry. Click an entry to jump; remove it with a trailing ×.
    - Dark mode shown in the reference: dark grey panel, white text, muted page numbers.
  - **Select mode** (no popover). A **menu button** in the top bar sets what selecting text does.
    - The button shows the current mode's icon: a copy icon (two overlapping squares) or a highlighter icon.
    - Clicking it opens a small dropdown with two items, each with an icon and a label:
      - **Instant Copy**
      - **Instant Highlight**

      The active item is marked with a filled row background.
    - The style is a rounded dropdown with soft row highlight, matching the reference screenshot the owner supplied.
    - **Highlight mode:** releasing a selection highlights it straight away. Selecting text that is already highlighted removes the highlight (overlap rules in §3.1).
    - **Copy mode:** releasing a selection copies the text to the clipboard straight away and shows a brief "Copied" toast. No highlight is made.
    - The browser's selection clears after the action. ⌘C still works in either mode.
    - The mode is remembered, like the other reader settings. The default is **Highlight**.
  - **Bookmark button** in the toolbar toggles a bookmark on the current page.
  - **Dark mode:** a theme choice of **Light** (warm paper, `#fbf8f3`), **Dark** (reading view `#1f1f1f`, sidebar and cards `#262626`; nothing near-black) or **System** (follows the OS, the default). It applies to the whole app *and* to the book's pages. Highlight colors are tuned per theme so yellow stays readable on dark.
  - **Font choice:** a short, curated list:
    - **Publisher default** (the book's own CSS)
    - **Literata** (serif, designed for e-reading)
    - **Georgia** (system serif)
    - **Inter** (sans)
    - **Atkinson Hyperlegible** (high legibility)

    The chosen font overrides the book's body font. Headings and code keep their own styles.
  - Toolbar: ☰, ← Library, book title, then an icon group: **[🔖 bookmark page] [select-mode menu]**, then the page-mode toggle, text size and **Aa** (a menu with font + theme).
  - The icons are outline style, as in the reference: plain icons with a subtle rounded background on hover or when active.
  - **Bookmark page button** sits right next to the select-mode button. It toggles a bookmark on the current page, shown as an outline icon when there's no bookmark and filled when the page is bookmarked. A red bookmark marker hangs from the top-right corner of the book area while the page is bookmarked; clicking it removes the bookmark. Bookmarks are added with this button, and removed with the button, the marker or the sidebar ×.
  - Footer (bottom bar), one row: `‹ │ 9/241 · Chapter 1 │ page slider │ ›`, using **virtual pages** (see below). The slider previews the page while dragging and jumps by `{ charOffset }` on release.
  - **Page numbers are virtual pages** (owner's choice):
    - When a book is imported, its text is split into fixed pages of about **2,000 characters**, like a printed page. That's the same idea as Kindle "locations" and Adobe page numbers.
    - Page numbers **never change** with font, text size, window size or 1/2-page mode, and they match across devices.
    - The chapter list, highlights, bookmarks, search results and footer all use them.
    - Accepted tradeoff: one arrow press doesn't always move exactly +1 virtual page.
  - **Resumes** where you left off.
  - Page mode, text size, font, theme and sidebar state are remembered (per device, global rather than per book).
  - On narrow screens the sidebar becomes a slide-over panel.
- **Simple design:** the book is the focus, with a warm paper-like background, a serif reading font and very little interface.

### 3.1 Highlight overlap rules (Highlight mode) *(confirmed by the owner)*

| The selection is… | Result |
|---|---|
| on plain text only | new highlight |
| **entirely inside** existing highlight(s) | **only the selected part** is un-highlighted. If that's the middle of a highlight, the highlight splits into two. |
| **partly** on a highlight and partly on plain text | merged into **one** highlight covering both |
| spanning two highlights with plain text between them | merged into one highlight covering everything |

Each rule changes or creates `Highlight` records (a split = 1 updated + 1 new, a merge = 1 updated + the others soft-deleted), so sync later stays consistent.

### Phase 2: backend
- **Accounts:** register, log in, log out, with real authentication (see §7).
  - `REGISTRATION_ENABLED` env flag. **Off in production**, so the owner is the only account.
- **Server-side library:** uploaded EPUBs stored in S3-compatible object storage. Book metadata, bookmarks, highlights and reading progress stored in PostgreSQL. A logged-in user's web app reads and writes through the API instead of IndexedDB.
- **Move local books up:** after the first login, offer to upload the books and annotations from the browser's local library.
- **Public demo** at `/demo`:
  - No login. Opens the reader with 3 preloaded public-domain books from Project Gutenberg.
  - Everything works, but annotations stay **only in the visitor's browser**. The demo never writes to the server.
- **Landing page** at `/`: a short description, "Try the demo" and "Log in".
- **Local dev:** `docker compose up` starts PostgreSQL + MinIO (S3-compatible storage).
- **CI:** GitHub Actions runs lint, typecheck and build for both apps on every PR.

## 4. Non-goals (for Phases 1–2)

- Formats other than EPUB, and DRM-protected EPUBs (Phase 6 / never).
- Cross-device sync with conflict resolution (Phase 5). In Phase 2 the server is simply the source of truth for a logged-in web user.
- Native apps (Phases 3–4).
- Public sign-up, sharing, social features, multiple users in production.
- Notes on highlights, multiple highlight colors, search across the whole library, line-spacing and margin controls. Possible later additions, not now.
- A book store or catalog beyond the 3 demo books.
- **Drawing on pages** (freehand pen tool, as some readers have). The owner explicitly doesn't want it.

## 5. Anti-goals: failure even if it "works"

- **Strangers can upload files to the server or write to the database.** Registration must truly be off in production, and the demo must be unable to write to the server.
- **Losing highlights or bookmarks.** This includes positions that break after changing text size, page mode or window size.
- **A cluttered reading screen.** If a feature needs more interface on screen, it goes in the sidebar or a menu.
- **A data model that blocks sync or PDF later** (see §6).

## 6. Data model (shared by web, API and later native apps)

Defined once in `packages/shared` as TypeScript types, mirrored by the Prisma schema.

- **IDs:** UUIDs, generated on the client. Native apps and offline clients can create records without asking the server.
- **Timestamps:** every record has `createdAt` and `updatedAt`.
- **Deletes are soft:** `deletedAt` is set instead of removing the row. Sync later needs to know that something was deleted.

**Main types:**
- **`Book`:** `id`, `title`, `author`, `language?`, `format: "epub"`, `fileHash` (SHA-256 of the file, so the same book matches across devices), `fileKey` (where the file is stored), `coverKey?`, `createdAt`, `updatedAt`, `deletedAt?`
- **`Book.pageMap`:** computed once at import.
  - For each spine item (chapter file): `href`, `charCount`, `firstPage`.
  - The virtual page of any `Locator` = `firstPage(href) + floor(progression × charCount / 2000)`.
  - It's computed on each device from the same file, so it's deterministic and doesn't need syncing. Bump a `pageMapVersion` if the algorithm ever changes.
- **`ReadingProgress`:** `bookId`, `locator`, `totalProgression` (0–1), `updatedAt`. One per book per user.
- **`Bookmark`:** `id`, `bookId`, `locator`, `label?` (defaults to the chapter title + a text snippet), timestamps, `deletedAt?`
- **`Highlight`:** `id`, `bookId`, `locator` (a range), `text` (the highlighted text), timestamps, `deletedAt?`

**`Locator` is format-neutral.** It's modeled on Readium's Locator, so the Swift and Kotlin Readium toolkits can read it later:
```ts
type Locator = {
  href: string;              // chapter/resource inside the book
  progression?: number;      // 0–1 within that chapter
  totalProgression?: number; // 0–1 within the whole book
  cfi?: string;              // EPUB-specific precise position (from foliate-js)
  text?: { before?: string; highlight?: string; after?: string }; // fallback for re-finding text
  page?: number;             // reserved for PDF (Phase 6)
};
```

Positions are **never** stored as page numbers for EPUB, because page numbers change with text size and page mode.

## 7. Technical design

**Stack:**
- **Monorepo:** pnpm workspaces: `apps/web`, `apps/api`, `packages/shared`, and `docker-compose.yml`.
- **Web:** Next.js (App Router) + React + TypeScript + Tailwind CSS + shadcn/ui.
  - The reader is a client component, because foliate-js needs the browser.
- **EPUB engine:** **foliate-js**, added as a git submodule pinned to a specific commit.
  - It's used **only** behind our own `Reader` interface (`open(file)`, `goTo(locator)`, `next()`, `prev()`, `setLayout({ pages, textSize })`, `addHighlight`, `removeHighlight`, plus events for `relocated`, `selection` and `toc`).
  - Nothing else imports foliate-js. If it breaks or gets replaced, only one module changes.
- **Storage abstraction:** a `LibraryStore` interface with two implementations:
  - `LocalStore`: Dexie over IndexedDB. Used in Phase 1 and the demo.
  - `ApiStore`: REST calls to the API. Used when logged in.
  - The UI doesn't know which one it's using.
- **API:** NestJS + Prisma + PostgreSQL, REST with JSON.
  - Book files are uploaded through the API and stored in S3-compatible storage (MinIO locally).
  - Files are served back to the owner only.
- **Auth:**
  - Email + password, with passwords hashed using argon2.
  - Opaque session tokens stored in PostgreSQL. Revocable and simple.
  - The web app gets the token as an httpOnly, Secure, SameSite=Lax cookie. Native apps (Phase 3) will send the same token as an `Authorization: Bearer` header.
  - Next.js proxies `/api/*` to NestJS, so the browser sees one origin and cookies just work.
- **Theme and fonts:**
  - The app UI uses Tailwind's `dark:` variants (class-based, driven by the theme setting).
  - Book pages get the theme colors and the chosen font through CSS that the `Reader` interface injects into foliate-js (`setAppearance({ theme, font })`).
  - The fonts also have to be loaded inside the book's iframe, not only in the app.
- **Demo books:** 3 public-domain EPUBs from Project Gutenberg, served as static files by Next.js.

**REST resources (outline; the builder fleshes it out):**
- `POST /auth/register` (blocked when the flag is off), `POST /auth/login`, `POST /auth/logout`, `GET /me`
- `GET/POST /books`, `GET /books/:id/file`, `DELETE /books/:id`
- `GET/PUT /books/:id/progress`
- `GET/POST /books/:id/bookmarks`, `DELETE /bookmarks/:id`
- `GET/POST /books/:id/highlights`, `DELETE /highlights/:id`

## 8. Approaches considered

**Repo layout**
- ✅ **TypeScript monorepo (web + API + shared types).** Picked because type changes land in one PR and the compiler catches mismatches. Same reasoning as the KMP repo.
- ❌ Separate web and API repos: shared types would need publishing or copying.
- ❌ Kotlin/JS or Wasm web app inside the KMP repo: the owner chose TypeScript.

**EPUB rendering**
- ✅ **foliate-js.** Modern, actively used (Foliate, Readest), runs fully in the browser with no server, and already covers MOBI, FB2, CBZ and experimental PDF for later.
  - Risk: no stable API and no releases. That's why it's pinned and wrapped.
- ❌ Readium TS toolkit: active, but its web navigator expects books converted server-side (Readium's Go toolkit). That conflicts with a local-only Phase 1. Worth reconsidering when native apps use Readium Swift/Kotlin.
- ❌ epub.js: the newest official release found is from 2020, so it's effectively unmaintained.

**Web framework**
- ✅ **Next.js.** Matches job postings and hosts the landing page and demo. Tradeoff: more than a local-only reader strictly needs.
- ❌ Vite + React: simpler, but less job-relevant.

**Backend**
- ✅ **NestJS + PostgreSQL + Prisma.** The most common combination in the postings sampled.
- ❌ Next.js route handlers only: simpler, but less backend practice and less transferable.
- ❌ Python, Go or Java: appear in postings but less often, and would split the stack across two languages.

**Accounts in production**
- ✅ **Real auth with registration switched off, plus a public demo (A + C).** The owner chose this.
- ❌ One shared password: skips the auth skills employers check.

## 9. Decided by the owner
- Users upload their own books. EPUB first, other formats later.
- Web app first, in TypeScript. Sync is last.
- The KMP project lives in one repo, separate from the web.
- The backend comes right after the web reader.
- Accounts are real but registration is hidden in production. A public demo is available.
- The stack should fit Czech fullstack job postings.
- Reader layout: sidebar open by default and hideable, 1/2-page toggle, text size control.
- No selection popover. Instead, a top-bar toggle chooses what selecting does (Highlight or Copy), as in Readable. In Highlight mode, selecting highlighted text removes the highlight.
- Dark mode and font choice are in Phase 1.
- The top bar has a bookmark-page button next to the select-mode menu (Instant Copy / Instant Highlight), styled like the reference screenshot. No drawing tool.
- Sidebar from the owner's reference:
  - book header with an ⓘ info modal
  - chapters with page numbers and a "Current position" row
  - bottom tabs for chapters, highlights and bookmarks
  - search in the book, with results grouped by chapter
  - pin to keep the sidebar open
  - no ≡ menu
- Virtual pages for stable page numbers.
- Confirmed from Claude's proposals:
  - text size instead of true zoom
  - one highlight color and no notes yet
  - reader settings global per device
  - English UI
  - 100 MB upload limit
- The highlight overlap rules in §3.1: precise un-highlighting with splits, and merging when a selection partly overlaps.

## 10. Calls made by Claude (open to change)
- pnpm workspaces. Dexie for IndexedDB.
- Opaque session tokens + httpOnly cookie, with Bearer for native apps later. Next.js proxies `/api`.
- Client-generated UUIDs, soft deletes, the format-neutral `Locator`.
- Demo annotations stay in the visitor's browser only. 3 Project Gutenberg books.
- MinIO for local file storage.
- Themes are Light, Dark and System (System is the default). There's no sepia. The 5 fonts listed in §3, self-hosted from `apps/web/public/fonts` (woff2 copied from `@fontsource/*` by `scripts/copy-fonts.mjs`, latin subset) instead of through `next/font`, because the book's iframe needs plain font URLs and `next/font` doesn't expose them. The UI font is the same self-hosted Inter (mono is a system stack), so nothing is fetched from Google at runtime or at build time. Font and theme live in an **Aa** menu so the toolbar stays clean.
- Phase 1 runs locally (`pnpm dev`). The first public deployment happens at the end of Phase 2, and it should **fit in free tiers**.
- Virtual page size is 2,000 characters of visible text (whitespace collapsed).
- Two additions to §6: `Highlight.span`, `Bookmark.charOffset` and `ReadingProgress.charOffset` hold absolute character offsets (needed for overlap math and page numbers); `PageMap.toc` holds the TOC with offsets (for chapter page numbers).
- Search options are Match case and Whole words. Search runs through foliate-js's built-in search and is wrapped by the `Reader` interface (`search(query, options)` returning an async stream of results grouped by chapter).

## 11. Left to the builder
- Exact visual styling within "warm paper, serif text, minimal interface" (Tailwind theme, shadcn components).
- Lint and format setup, folder structure inside each app, and API error format.
- Which 3 Gutenberg books. Cover extraction details.
- **Tests:** ask the owner before writing any.
- **Hosting and production file storage** (for example Vercel + Railway/Fly + Cloudflare R2): needed only at the end of Phase 2.
