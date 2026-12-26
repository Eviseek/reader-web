# reader-web

A personal EPUB reader for the browser. Import a book, read it in one or two pages, and keep your highlights, bookmarks and place in it. Phase 1 is local only: everything is stored in your browser (IndexedDB). Accounts and a server come in Phase 2.

![Reading Pride and Prejudice in dark mode with a highlight and the sidebar](docs/screenshot.png)

## Stack
- **Next.js 16** (App Router, React 19), **Tailwind 4**, **shadcn/ui**: the web app in `apps/web`.
- **foliate-js** (git submodule): parses EPUBs and paginates them. Chosen over writing our own renderer because EPUB layout is the hardest part of this app.
- **Dexie** over IndexedDB for the local library; **Vitest** for unit tests; **Playwright** for end-to-end tests.
- `packages/shared` (`@reader/shared`): types and pure logic (virtual page math, highlight split/merge). It has no browser code, so Phase 2's server can reuse it.

## Run it
Needs Node 24 and pnpm (via corepack).

```sh
git clone <this repo> && cd reader-web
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

`apps/web/e2e/walkthrough.spec.ts` is the whole Phase 1 story in one browser session (import, read, dark + Literata, highlight split/merge, copy, bookmark, search, reload). Its screenshots are `apps/web/e2e/__screenshots__/walkthrough-*.png`.

## Architecture in short
- **`Reader` interface** (`src/lib/reader/reader.ts`): the only reader API the UI uses. foliate-js is imported *only* in `src/lib/reader/foliate/`. Why: the UI stays independent of one library's quirks, and swapping or upgrading it touches one folder.
- **`LibraryStore` interface** (`src/lib/store/library-store.ts`): books, progress, highlights, bookmarks. Phase 1 implements it with Dexie. Why an interface: Phase 2 adds an API-backed implementation and the UI doesn't change.
- **Virtual pages**: each book is split into pages of 2,000 visible characters, so page numbers don't change with font, size or window. Positions are stored as a `Locator` plus absolute character offsets, never as page numbers, so they survive layout changes.
- **`@reader/shared`**: the highlight overlap rules and page math live here and are unit-tested without a browser.
- **CSP** (`src/proxy.ts`, `src/lib/csp.ts`): books render in same-origin iframes, so a book's own scripts could run with our privileges. A per-request nonce policy blocks them; there is a test with a hostile book.

## Status
Phase 1 is complete. See [docs/phase-1-checklist.md](docs/phase-1-checklist.md) for each spec bullet against the PR that delivers it, and what is deferred. The spec and plan are in `docs/superpowers/`.
