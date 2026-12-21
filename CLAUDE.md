# reader-web

Personal EPUB reader web app. pnpm monorepo: `apps/web` (Next.js 16, App Router, Tailwind, shadcn/ui) and `packages/shared` (`@reader/shared`). See README.md for how to run it; the spec and plan are in `docs/superpowers/`. Read them before changing behavior.

## Commands (repo root)
- `pnpm dev`, `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm e2e` (Chromium, starts `next dev`), `E2E_PROD=1 pnpm e2e` (against `next build && next start`).
- Before reporting done, always run the FULL `pnpm typecheck && pnpm lint && pnpm test`. A spec-only change once broke the typecheck of another file; a focused test run doesn't show that.

## Rules
- foliate-js is imported only inside `apps/web/src/lib/reader/foliate/`. The UI uses the `Reader` interface.
- Never store EPUB positions as page numbers. Store a Locator plus absolute character offsets.
- Commits need owner approval unless already given. The owner is a junior dev: explain why, compare alternatives.
- The `web` package name must stay `web`.
- Plans follow `docs/superpowers/anthropic-guidance.md` (checks, evidence, fresh sessions, review, scope). When a plan says "follows the guidance", that's the file. New plans name it instead of repeating it.

## foliate-js
- Submodule at `apps/web/vendor/foliate-js`, pinned to `78914aef4466eb960965702401634c2cb348e9b1`. After cloning: `git submodule update --init`. Hand-written types: `foliate/foliate-types.ts`; update them when bumping.
- `vendor/` is excluded from ESLint and tsc. Ranges from the book iframe are from another realm: no `instanceof Range`/`Element`.
- Its paginator is `#locked` during a page turn and `goTo()` then silently returns. `FoliateReader` serializes turns (`this.turning`); don't call `view.goTo` around it.

## Gotchas
- **Test hook:** `window.__readerTest` is declared once, in `src/lib/reader/test-hook.ts`; specs must not redeclare it (two declarations of a global don't compile). Specs use `e2e/reader-hook.ts`. It is installed inline behind `NODE_ENV !== "production"` in `foliate-reader.ts`; keep it an inline `if`, not a method, or it stays in the prod bundle. Check: `grep -r "__readerTest" apps/web/.next/static` must find nothing after a build.
- **CSP:** `src/proxy.ts` (Next 16's name for middleware) sets a per-request nonce CSP, needed because books run in same-origin iframes. The nonce reaches next-themes via `headers()` in `app/layout.tsx`, which makes pages dynamic. `cacheComponents` is on in `next.config.ts`: dynamic data must sit under Suspense.
- **Search** groups matches by TOC entry (chapter heading), not by spine section, and merges across section boundaries.
- **Fixture** (`e2e/fixtures/pride-and-prejudice.epub`, EPUB2, no images): 367 virtual pages of 2000 chars (733,276 chars). TOC label for chapter 1 is `Chapter I.`, and chapter 3's is `He rode a black horse. CHAPTER III.`. "truth universally acknowledged" is at offset 29959, page 15, and the book opens on an image-only cover.
- **Bottom bar** (`BottomBar.tsx`) in two-page mode follows the first visible char, so after a jump it may show the previous chapter. After a slider jump it holds the target page until the reader moves.
- **Auto-hide:** the bars reveal only through the `BarZone` pointer/focus handlers, never on page pointer events or keydown (the book iframe's pointer events are not forwarded). On a phone (`narrow`) auto-hide is off (owner decision 0): the bars change only through taps and ✕. Taps come from the reader's `tap` event, detected in `foliate/` inside the book iframe (under 500 ms, under 10 px, no selection, not on a link or highlight; `x` is a fraction of the book area). `tapAction` in `tap-zones.ts` maps it: left 30 % back, right 30 % forward, middle toggles the bars (and closes an open panel). The bottom zone has `revealOnTap={false}`, so a finger there doesn't bring the bars back; the top zone does. Desktop ignores `tap`. Swipes are foliate's own (paginator touch handlers). E2E long presses use CDP `Input.synthesizeTapGesture` with a `duration`, which really selects a word.
- **Theme colours:** the CSS variable `--reading` must match `THEME_COLORS`; a drift test checks it. Change both together.
- **Page keys** (Space, arrows) live in `page-keys.ts`; don't add key handling elsewhere.
- **E2E rewrites screenshots:** `pnpm e2e` regenerates the tracked `apps/web/e2e/__screenshots__/*.png`. Review `git status` after a run and commit or revert them on purpose.
- **Page margins:** `PAGE_MARGIN_BLOCK = "0px"` in `foliate/styles.ts`: the page has no top/bottom band, so text runs from bar to bar. The page bookmark marker is sized by the book area (`<main>` is an `@container`), not the viewport: 48 px at `right-6` from `@min-[65rem]` (1040 px), else 24 px at `right-0`, in the page margin, so it covers no text. A pinned sidebar takes 280 px of the area.
- **Bookmark window:** "bookmarked on this page" is `[start, max(end, start+1))`, where `end` is the reader's `endCharOffset` (where the screen ends), not a fixed page size.
- **Slide animation (#18):** the bars slide with `SLIDE` (200 ms). The overlay sidebar stays mounted while it slides out, through `usePresence` (a timer, not `transitionend`, which never fires under reduced motion or in a hidden tab). The pinned sidebar does not animate: animating its width re-paginates the book every frame and drifts the position. Tap-guard tests run with reduced motion plus a CDP `fingerTap`.
- **Mobile layout (#19–#23):** below 768 px (`narrow` in the reader context) `ReaderView` renders `MobileTopBar`, `MobileBottomBar` and the `MobileContents` dialog instead of `TopBar`, `BottomBar` and `Sidebar` (chosen in JS, not CSS, so test ids exist once). There is no `sidebar`, `chapter-label` or `page-slider` there, and `page-count` exists only inside the open progress panel (`142 / 192`, with spaces): phone specs read the count from `ambient-page` (same `x/x` text, faded out while the bars show). The progress panel and the desktop bar share the slider's jump-and-hold logic, `useSliderJump()`. The bottom bar's panels expand above its 48 px zone (absolutely positioned) and the contents view is a modal over everything, so the book area never resizes. ✕ calls `chrome.hideNow()`. No Go back pill on a phone.
- **Measuring tests:** the `measure:` tests in `page-count.spec.ts` are evidence tools, skipped unless `MEASURE=1 pnpm e2e page-count.spec.ts`. The 150-turn walks take ~30 s and set their own 90 s timeout.
- **Page count:** a screen holding under 2000 chars moves the count by 0 or +1; a bigger screen (1260×766 and up) can move it by +2 or more, never back. Specs that assert a strict 0/+1 use 390×844 at 140% text.
- Next 16 differs from older versions: read `node_modules/next/dist/docs/` before using an API from memory.

## Conventions
- IDs `crypto.randomUUID()` on the client; deletes are soft (`deletedAt`); timestamps are ISO 8601 strings; UI copy in English.
