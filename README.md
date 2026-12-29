# reader-web

> **Work in progress.** Phase 1 (a local, in-browser reader) is done; a mobile layout is in review. The backend comes next.

An EPUB reader for the browser. Import your own books, read them page by page, and keep your highlights, bookmarks and place in each book. It's a tool I use for my own reading and a fullstack portfolio project: the stack was picked to match what Czech fullstack job postings ask for.

![Reading Pride and Prejudice in dark mode with a highlight and the sidebar](docs/screenshot.png)

## What it does today (Phase 1)
- **Library:** add EPUBs by file picker or drag and drop. Covers, titles, authors and reading progress. The same file added twice is recognised by its SHA-256 hash and not duplicated.
- **Paginated reading:** one or two pages, never one long scroll. Page keys (arrows, PageUp/Down, Space), a page slider, adjustable text size, and the bars hide while you read.
- **Stable page numbers:** each book is split into "virtual pages" of 2,000 characters, so page 42 stays page 42 whatever the font, size or window.
- **Highlights:** highlight a selection; overlapping highlights split and merge by clear rules. Copy text, bookmark pages.
- **Contents and search:** a sidebar with chapters, bookmarks and highlights, plus full-text search (match case, whole words) whose results stream in chapter by chapter.
- **Themes:** light and dark, and a choice of reading fonts.
- **Local only:** everything is stored in your browser (IndexedDB). There are no accounts or server yet.
- **In review:** a phone layout below 768 px (bottom bar with panels, tap zones and swipe to turn pages).

## Stack
| Area | Choice | Why |
|---|---|---|
| Web app | **Next.js 16** (App Router), **React 19**, **TypeScript** | What the job postings ask for most; also hosts the landing page and demo later. |
| UI | **Tailwind CSS 4**, **shadcn/ui** on Base UI, **zustand** | Accessible primitives I own the code for; small state store for reader settings. |
| EPUB engine | **foliate-js** (git submodule) | Parses and paginates EPUBs fully in the browser. EPUB layout is the hardest part of a reader, so it's not worth writing from scratch. |
| Storage | **Dexie** over IndexedDB | Books and annotations stay on the device in Phase 1. |
| Shared logic | `packages/shared` (`@reader/shared`) | Types, page math and highlight rules with no browser code, so the Phase 2 server can reuse them. |
| Tests | **Vitest** (unit), **Playwright** (end-to-end + screenshots) | Logic is tested without a browser; the UI is tested by driving a real one. |
| Monorepo | **pnpm** workspaces | Web app, shared code and (later) the API change together in one PR. |

## Architecture in short
- **`Reader` interface** (`src/lib/reader/reader.ts`): the only reader API the UI uses. foliate-js is imported *only* in `src/lib/reader/foliate/`, so the UI doesn't depend on one library's quirks and an upgrade touches one folder.
- **`LibraryStore` interface** (`src/lib/store/library-store.ts`): books, progress, highlights and bookmarks. Phase 1 implements it with Dexie; Phase 2 adds an API-backed version and the UI doesn't change.
- **Positions, not page numbers:** a place in a book is stored as a `Locator` (modelled on Readium's, so native apps can read it later) plus absolute character offsets. It survives font and layout changes.
- **Security:** books render in same-origin iframes, so a book's own scripts could run with the app's privileges. A per-request nonce Content-Security-Policy (`src/proxy.ts`, `src/lib/csp.ts`) blocks them, and a test opens a deliberately hostile book.
- **Sync-ready data:** client-generated UUIDs, soft deletes (`deletedAt`) and ISO timestamps everywhere, so cross-device sync later doesn't need a data migration.

## Roadmap
| Phase | What | Status |
|---|---|---|
| **1** | Web reader, local in the browser | ✅ Done; mobile layout in review |
| **2** | Backend: **NestJS + Prisma + PostgreSQL** REST API, books in S3-compatible storage (MinIO locally, via Docker Compose), real accounts with registration off in production, a public `/demo` with 3 public-domain books, a landing page, first deployment | Next |
| 3 | iOS + macOS app (SwiftUI) on the Phase 2 API, in a separate Kotlin Multiplatform repo | Planned |
| 4 | Android app (same KMP repo) | Planned |
| 5 | Sync across devices, with conflict handling | Planned |
| 6 | More formats, PDF first | Planned |

The full design is in [docs/superpowers/specs/](docs/superpowers/specs/), and known issues are tracked in [docs/todo.md](docs/todo.md).

## Run it
Needs Node 24 and pnpm (via corepack).

```sh
git clone https://github.com/Eviseek/reader-web.git && cd reader-web
git submodule update --init   # foliate-js lives in apps/web/vendor/foliate-js
pnpm install
pnpm dev                      # http://localhost:3000
```

| Command | What it does |
|---|---|
| `pnpm test` | Vitest unit tests (all packages) |
| `pnpm typecheck` | `tsc --noEmit` in every package |
| `pnpm lint` | ESLint |
| `pnpm e2e` | Playwright against `next dev` (Chromium) |
| `E2E_PROD=1 pnpm e2e` | Same, against `next build && next start` (test hooks compiled out) |

### On a real phone
The app needs a secure context (`crypto.subtle` for book hashes, `crypto.randomUUID` for IDs), which plain `http://<your-ip>:3000` is not. So the phone gets HTTPS with a locally trusted certificate (mkcert). Mac and phone on the same Wi-Fi.

One-time setup:
1. `brew install mkcert && mkcert -install` (asks for your Mac password: it adds mkcert's root CA to the keychain).
2. Send `$(mkcert -CAROOT)/rootCA.pem` to the iPhone (AirDrop), install it in Settings → General → VPN & Device Management, then turn it on in Settings → General → About → Certificate Trust Settings.

Each time:
```sh
pnpm dev:cert    # once, and again when the Mac's Wi-Fi IP changes; prints the phone URL
pnpm dev:https   # https://<Mac name>.local:3000 on the phone
```
`next.config.ts` lists the Mac's LAN names in `allowedDevOrigins` (Next blocks dev assets for other hostnames). Debug the phone from Safari on the Mac: Develop → your iPhone (needs Web Inspector on in the phone's Safari settings).

`apps/web/e2e/walkthrough.spec.ts` runs the whole Phase 1 story in one browser session (import, read, dark theme and a font change, highlight split/merge, copy, bookmark, search, reload). Its screenshots are in `apps/web/e2e/__screenshots__/`.

## How it's built
Each feature starts as a written spec and a step-by-step plan (`docs/superpowers/`), is built with AI pair programming (Claude Code), and lands as a reviewed pull request with unit and end-to-end tests. [docs/phase-1-checklist.md](docs/phase-1-checklist.md) maps every Phase 1 spec bullet to the PR that delivers it.
