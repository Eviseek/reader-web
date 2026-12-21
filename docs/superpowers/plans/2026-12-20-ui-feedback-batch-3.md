# UI Feedback (Batch 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the owner's batch 3 feedback (#13–#18): a taller reading area, a bigger bookmark marker, page numbers sized to a printed page (fixes the skipped/repeated count), clearer bookmark chapter groups, separate Copy and Highlight buttons, and bars and sidebar that slide.

**Architecture:** Same layering as before. The UI reaches foliate only through the `Reader` interface. Pure logic (page-map upgrade, the bookmark window, enter/exit timing) gets Vitest tests. UI behaviour gets Playwright tests plus a screenshot a person looks at. Positions stay Locators plus character offsets. A page number is only a label computed from `charOffset`, so changing the page size moves no stored position.

**Tech Stack:** Next.js 16, React 19, Tailwind 4, shadcn/ui on Base UI, zustand, Dexie (IndexedDB), foliate-js (pinned submodule), Vitest + jsdom + fake-indexeddb, Playwright.

**Spec:** `docs/feedback/ui-feedback.md` items #13–#18 (the source of truth; #15 holds the owner's repro and decision of 2026-12-20) and `docs/superpowers/specs/2026-12-17-reader-web-design.md` (§3; page size at lines ~103, ~164, ~279). Each task edits the spec lines it changes in the same commit.

## Guidance

Follows `docs/superpowers/anthropic-guidance.md`. Scope: #13–#18 only.

## Owner decisions needed (this plan uses the defaults below until the owner answers)

1. **#13, how tall.** foliate's paginator keeps a **48 px empty band above and below the text** (its `margin` attribute, default `48px`), on top of our 48 px bars. That's ~96 px lost at each edge, 25 % of a 766 px window. **Default: set the band to `0px`**, so the first and last lines touch the bars. Alternatives: `12px` (a little breathing room, still ~70 px taller than today), or letting the page run *under* the bars. That last one is rejected because visible bars would cover lines of text.
2. **#15, page size.** Task 3 measures how many characters one screen holds. **Default rule:** `PAGE_SIZE` = the most characters on any screen at 1260×766, 1 page, default font and size, rounded up to the next 100, then kept within **2000–2400**. If the measurement is over 2400, stop and ask, because skips would remain in the owner's own window even at print size. At 2000 the fixture has 367 pages (in print it's 300–400).
   - In **2-page mode** the count shows the left page, so it moves by about 2 per turn, like a printed spread (14–15, then 16–17). This plan treats that as expected, not as a skip.
3. **#16, heading colour.** **Default:** warm orange, `#9a3412` light / `#fdba74` dark (both ≥ 4.5:1 on the sidebar), medium weight. Alternative: the theme's `--primary`, which is less distinct in dark mode.
4. **#17, button behaviour.** **Default:** the two buttons act like radio buttons. Exactly one is pressed, and pressing the other switches the mode. There's no "neither" state, because a selection always copies or highlights today. A "do nothing" mode would be a new setting (out of scope).
5. **#18, pinned sidebar.** **Default:** only the *overlay* (unpinned) sidebar slides. A pinned sidebar takes width from the book. Animating that width would re-paginate the book on every frame, which is slow and can move the reading position (the known resize drift). So pinning or unpinning, and opening or closing a pinned sidebar, stay instant.

## Global Constraints

- Branch from `ui/batch-3` (it sits on `ui/09-walkthrough`; PRs #1–#22 are still open and stacked). One branch and one draft PR per task, stacked: `ui/10-taller-page`, `ui/11-bigger-marker`, `ui/12-visible-range`, `ui/13-page-size`, `ui/14-bookmark-headings`, `ui/15-select-buttons`, `ui/16-slide`, `ui/17-walkthrough`. **Ask the owner before the first commit.** Approval from the batch 1–2 run doesn't carry over. Never merge.
- Before reporting a task done, run the full `pnpm typecheck && pnpm lint && pnpm test` plus the task's e2e spec, and paste the output. After any `pnpm e2e`, check `git status` for rewritten screenshots and commit or revert them on purpose.
- foliate-js is imported only inside `apps/web/src/lib/reader/foliate/`.
- Never store positions as page numbers. The new page size changes labels only.
- Page-count format stays `8/500` in the bottom bar and the hidden-mode corner, and `p. 8` in sidebar lists.
- Timings: the bars and the overlay sidebar move in **200 ms**, `ease-out`. With `prefers-reduced-motion: reduce`, every movement is instant (`motion-reduce:transition-none`, and the exit delay is 0).
- The bars hide **without resizing the book area** (unchanged from #8). Sliding happens inside the bar zones, which keep their 48 px.
- Text contrast ≥ 4.5:1 (WCAG AA) in both themes. The marker icon stays ≥ 3:1 (WCAG 1.4.11).
- UI copy is English: "Instant Copy", "Instant Highlight", "Remove bookmark".
- **Out of scope:** a key-bindings setting, a "no action" select mode, collapsible bookmark groups, and a page range (`14–15`) in 2-page mode.

## Review Focus

1. **Bookmark on a screen with no text** (the image-only cover, a full-page image). The visible range is empty there (end = start), so a plain `[start, end)` window would never match, and the marker and the top-bar toggle would show "not bookmarked" for a bookmarked cover. Expected: the window is at least `[start, start + 1)`. Unit test in Task 3.
2. **A library imported before this change.** Books saved with `pageSize: 1500` must show the new counts after the upgrade, without re-importing. They keep the same reading position, bookmarks and highlights. Dexie upgrade test in Task 4.
3. **Narrow windows (390×844).** The text area there is nearly full width, so with no top band (Task 1) the bigger marker (Task 2) covers the end of the first line. Expected: it covers no more than the last ~2 characters of one line and remains clickable. Screenshot check in Task 2.
4. **Toggling the overlay sidebar twice within 200 ms.** Close, then reopen while the panel is still sliding out. Expected: it ends up open and mounted, with no flicker or unmount. E2E in Task 7.
5. **Keyboard focus in a sidebar that's closing.** If focus is inside the overlay sidebar when it closes (Escape, or "Hide sidebar"), focus must not stay in the panel that's leaving. Expected: the panel is `inert` while leaving, and focus moves to the book area, so Space turns the page. E2E in Task 7.

---

### Task 1: Taller reading area (#13)

**Files:**
- Modify: `apps/web/src/lib/reader/foliate/foliate-reader.ts` (`applyLayout`)
- Modify: `apps/web/src/lib/reader/foliate/styles.ts` (export the constant)
- Modify: `apps/web/e2e/reader.spec.ts`; design spec §3 (reading-area line)

**Interfaces:**
- Produces: `export const PAGE_MARGIN_BLOCK = "0px"` in `styles.ts` (Decision 1). `applyLayout()` also calls `renderer.setAttribute("margin", PAGE_MARGIN_BLOCK)`. foliate copies it into `--_margin`, which sizes the empty header/footer grid rows above and below the text (`paginator.js` `attributeChangedCallback`).

- [ ] **Step 1: Write the failing e2e test** `reader.spec.ts › "text runs from the top bar to the bottom bar"`. At 1260×766, 1 page, page ≥ 20: read the book iframe's rect (`renderer.getContents()[0].doc.defaultView.frameElement.getBoundingClientRect()`, inside `page.evaluate`) and the rects of `bar-zone-top` and `bar-zone-bottom`. Assert `|iframe.top − top.bottom| ≤ 1` and `|bottom.top − iframe.bottom| ≤ 1`.
- [ ] **Step 2: Run** `pnpm e2e reader.spec.ts -g "top bar to the bottom bar"`. Expected: FAIL, about 48 px off at each edge.
- [ ] **Step 3: Implement** the constant and the `setAttribute` call.
- [ ] **Step 4: Run** the test, the whole `reader.spec.ts`, and the full suite. Expected: PASS. Take a screenshot `e2e/__screenshots__/ui-13-taller.png` at 1260×766, bars shown, and look at it: no empty band between the bars and the text.
- [ ] **Step 5: Commit** `feat(web): reading area uses the full height between the bars`.

---

### Task 2: Bookmark marker 1.5× (#14)

**Files:**
- Modify: `apps/web/src/components/reader/PageBookmarkMarker.tsx` (icon `size-8` → `size-12`, i.e. 32 → 48 px; keep `right-6 top-0`)
- Modify: `apps/web/e2e/bookmarks.spec.ts`

- [ ] **Step 1: Write the failing e2e test** `bookmarks.spec.ts › "marker is 48 px"`: bookmark the page, then assert the marker's `svg` bounding box is 48×48 (±1).
- [ ] **Step 2: Run it.** Expected: FAIL (32×32).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm e2e bookmarks.spec.ts` and the full suite. Expected: PASS. Refresh `ui-05-marker-light.png` / `ui-05-marker-dark.png` and add `ui-14-marker-narrow.png` at 390×844 (Review Focus 3). Look at the narrow one and say in the report how much of the first line the marker covers.
- [ ] **Step 5: Commit** `feat(web): bigger bookmark marker`.

---

### Task 3: Where a screen ends, and measuring the count (#15, part A)

Today the reader reports only where a screen *starts*. "Is this screen bookmarked?" guesses its end as start + `PAGE_SIZE`. Once pages get bigger (Task 4), that guess would show the marker on the screen *before* a bookmark too. foliate already passes the visible range in its `relocate` event, so report the end as well. The same value lets us measure how many characters a screen holds, which is the evidence the debugging rule asks for before changing the page size.

**Files:**
- Modify: `apps/web/src/lib/reader/reader.ts` (`RelocateEvent`), `foliate/foliate-reader.ts` (`onRelocate`), `lib/reader/test-hook.ts`, `foliate/install-test-hook.ts`
- Modify: `apps/web/src/lib/reader/bookmarks.ts`, `bookmarks.test.ts`, `use-bookmarks.ts`, `components/reader/BookmarkButton.tsx`, `components/reader/PageBookmarkMarker.tsx`
- Create: `apps/web/e2e/page-count.spec.ts`

**Interfaces:**
- Produces:
  - `type RelocateEvent = { locator: Locator; charOffset: number; endCharOffset: number }`. `endCharOffset` is the absolute, exclusive end of the visible text. It's `section.firstChar + offsetOfPoint(doc, range.endContainer, range.endOffset)`, clamped to the section. With no range, it's `Math.min(charOffset + map.pageSize, map.totalChars)`. In 2-page mode it covers both columns.
  - `bookmarksOnPage(bookmarks: Bookmark[], start: number, end: number): Bookmark[]` and `isPageBookmarked(bookmarks: Bookmark[], start: number, end: number): boolean`. Window `[start, max(end, start + 1))`. Callers pass `relocate.charOffset, relocate.endCharOffset`.
  - Test hook member `relocate(): { charOffset: number; endCharOffset: number } | null`, the last relocate event.

- [ ] **Step 1: Rewrite the window tests** in `bookmarks.test.ts`:
  - `in window`: a bookmark at 1000 with `(1000, 1800)` → true; at 1799 → true; at 1800 → false; at 999 → false.
  - `empty screen still matches its start` (Review Focus 1): a bookmark at 500 with `(500, 500)` → true; at 501 → false.
  - `deleted bookmarks never match`.
- [ ] **Step 2: Run** `pnpm --filter web exec vitest run src/lib/reader/bookmarks.test.ts`. Expected: FAIL (wrong arity or old window).
- [ ] **Step 3: Implement** the event field, the new signatures, the three call sites and the hook member. `bookmarks.ts` no longer imports `PAGE_SIZE`.
- [ ] **Step 4: Write the measuring spec** `page-count.spec.ts › "measure: characters per screen"`. It records data and asserts nothing yet; Task 4 adds the assertion. For each window size `1260×766` (1 page), `1920×1080` (1 page) and `1920×1080` (2 pages):
  1. go to `{ charOffset: 0 }`;
  2. press ArrowRight 150 times (40 for the 1920 cases);
  3. after each turn, wait for the hook's `charOffset` to change, then record `{ count, charOffset, endCharOffset }`.

  Push annotations for the maximum `endCharOffset − charOffset`, and for the list of steps where the count rose by more than 1 or stayed the same. Put the shared walk into a `walkScreens(page, turns)` helper in the spec, because Task 4 reuses it.
- [ ] **Step 5: Run** the full suite and `pnpm e2e page-count.spec.ts bookmarks.spec.ts`. Expected: PASS. **Report the annotations to the owner.** They are the evidence for or against the hypothesis in #15. Also give the owner this check for their own book in `pnpm dev` (open DevTools on the 360 / 362 / 362 screens): `window.__readerTest.relocate()`. If a screen holds more than 1500 chars at the 360 → 362 step, the cause is confirmed. **Don't start Task 4 until the numbers are in and the rule from Decision 2 has picked `PAGE_SIZE`.**
- [ ] **Step 6: Commit** `feat(web): reader reports where a screen ends; bookmark window uses it`.

---

### Task 4: Page size of a printed page (#15, part B)

**Files:**
- Modify: `packages/shared/src/types.ts` (`PAGE_SIZE` = the value from Task 3, `PAGE_MAP_VERSION = 2`), `packages/shared/src/pages.ts`, `pages.test.ts`
- Modify: `apps/web/src/lib/store/local-store.ts` (Dexie `version(3)`), `local-store.test.ts`
- Create: `apps/web/e2e/fixture-facts.ts`
- Modify: every spec with a literal `489` or fixture page `20` (`grep -rln "489" apps/web/e2e`: footer.ts, walkthrough, search, reader, sidebar, appearance, highlights, bookmarks), `page-count.spec.ts`
- Modify: `CLAUDE.md` (Fixture line), design spec lines ~103, ~164, ~279

**Interfaces:**
- Produces:
  - `upgradePageMap(map: PageMap): PageMap` in `pages.ts`. A version-1 map gets `{ ...map, version: PAGE_MAP_VERSION, pageSize: PAGE_SIZE }`. A current map comes back as the same object. Character counting didn't change, so `sections`, `toc` and `totalChars` stay valid. No re-parse is needed. A future version that changes counting will need a rebuild from the file instead.
  - Dexie `this.version(3).stores({}).upgrade(tx => tx.table("books").toCollection().modify(b => { b.pageMap = upgradePageMap(b.pageMap); }))`. Why a Dexie upgrade rather than fixing maps when a book opens: it runs once per database, before any read, so the library grid, the reader and the sidebar never see a stale map. That's the standard way to migrate stored data in IndexedDB.
  - `e2e/fixture-facts.ts`: `FIXTURE_TOTAL_CHARS = 733_276`, `TRUTH_OFFSET = 29_959`, `TOTAL_PAGES = Math.ceil(FIXTURE_TOTAL_CHARS / PAGE_SIZE)`, `TRUTH_PAGE = Math.floor(TRUTH_OFFSET / PAGE_SIZE) + 1`. Specs import these instead of literals, so the next size change touches one file.

- [ ] **Step 1: Write failing unit tests.**
  - `pages.test.ts › upgradePageMap`: a v1 map with `pageSize: 1500` → `version === 2`, `pageSize === PAGE_SIZE`, `sections`/`toc`/`totalChars` deep-equal the input. A v2 map → `toBe` the same object.
  - `local-store.test.ts › "upgrades page maps saved by schema v2"`: open a raw `Dexie` with the same name at version 2 (the v1+v2 stores), put a book whose map is v1 / 1500, close it, then open `LocalStore`. `getBook` returns `pageMap.pageSize === PAGE_SIZE`. Its progress row and bookmarks are unchanged (Review Focus 2).
- [ ] **Step 2: Run** `pnpm test`. Expected: those FAIL.
- [ ] **Step 3: Implement** the constants, `upgradePageMap` (exported from `index.ts`) and the Dexie upgrade.
- [ ] **Step 4: Add the assertion** `page-count.spec.ts › "1-page at 1260×766: the count never skips"`. Use `walkScreens` for 150 turns and assert every step changes the count by 0 or +1. Keep the measuring test.
- [ ] **Step 5: Replace fixture literals** with `fixture-facts.ts`. Update CLAUDE.md's Fixture line and the spec's three lines with the new numbers. Then check the comment in `bookmarks.spec.ts` ("41 chars before" the page boundary). It still holds only if `PAGE_SIZE` divides 30 000 (true for 2000 and 1500, false for 2400). Rewrite it if not.
- [ ] **Step 6: Run** the full suite and the whole `pnpm e2e`. Expected: all PASS. Then report the totals: fixture pages, and the max chars per screen in each window from the annotations.
- [ ] **Step 7: Commit** `feat: page numbers sized to a printed page (#15)`.

---

### Task 5: Clearer chapter groups in Bookmarks (#16)

**Files:**
- Modify: `apps/web/src/app/globals.css` (`--group-heading` in `:root` `#9a3412` and `.dark` `#fdba74`; map `--color-group-heading` in `@theme inline`)
- Modify: `apps/web/src/components/sidebar/BookmarkList.tsx` (heading `text-xs font-medium text-group-heading`; each section except the first gets `not-first:border-t not-first:border-border/60 not-first:pt-3`)
- Modify: `apps/web/src/lib/color.test.ts`, `apps/web/e2e/bookmarks.spec.ts`

- [ ] **Step 1: Write a failing contrast test** `color.test.ts › "group heading is readable on the sidebar"`. Read `--group-heading` from both blocks of `globals.css` (same parsing as the `--reading` drift test in `styles.test.ts`) and assert `contrastRatio(heading, "#fafafa") ≥ 4.5` (light sidebar, `oklch(0.985 0 0)`) and `contrastRatio(heading, "#262626") ≥ 4.5` (dark).
- [ ] **Step 2: Run it.** Expected: FAIL (variable missing).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Extend** `bookmarks.spec.ts`: with bookmarks in two chapters, the first `bookmark-group` has `border-top-width: 0px` and the second has `1px`, and the heading colour differs from the snippet colour. Run it, plus the full suite. Refresh `ui-06-bookmark-groups.png` (light) and add `ui-16-bookmark-groups-dark.png`, then look at both.
- [ ] **Step 5: Commit** `feat(web): coloured chapter headings and dividers in Bookmarks`.

---

### Task 6: Copy and Highlight as two buttons (#17)

**Files:**
- Create: `apps/web/src/components/reader/SelectModeButtons.tsx`. Delete `SelectModeMenu.tsx`.
- Modify: `apps/web/src/components/reader/chrome-styles.ts` (move `TOOLBAR_ICON_BUTTON` and `TOOLBAR_ICON_STROKE` here from the deleted file), `BookmarkButton.tsx` (new import), `TopBar.tsx`
- Modify: `apps/web/e2e/highlights.spec.ts`, `walkthrough.spec.ts` (every "Select mode" / menu-item step). Delete `select-menu*.png`.

**Interfaces:**
- Produces: `SelectModeButtons()`, a `<div role="group" aria-label="Select mode">` with two `Button`s (`variant="ghost" size="icon"`, `TOOLBAR_ICON_BUTTON`): `aria-label="Instant Copy"` (Copy icon) and `aria-label="Instant Highlight"` (Highlighter icon). Each has `aria-pressed={selectMode === id}`, a `title` equal to its label, and `onClick={() => set({ selectMode: id })}` (Decision 4). There's no menu, so there's no `useChromeHold`.

- [ ] **Step 1: Write the failing e2e test** `highlights.spec.ts › "copy and highlight are separate buttons"`. Both buttons are visible in the top bar. Clicking "Instant Copy" sets it `aria-pressed=true` and "Instant Highlight" to false. Selecting text then shows the "Copied" toast and draws no highlight. Clicking "Instant Highlight" flips both, and the next selection draws a highlight. A `getByRole("button", { name: "Select mode" })` has count 0.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement**, and update the old menu steps in both specs.
- [ ] **Step 4: Run** `pnpm e2e highlights.spec.ts walkthrough.spec.ts` and the full suite. Expected: PASS. Take `ui-17-select-buttons.png` and `ui-17-select-buttons-dark.png` (top bar crop) and look at them: the pressed state is visible in both themes.
- [ ] **Step 5: Commit** `feat(web): copy and highlight as two top-bar buttons`.

---

### Task 7: Bars and overlay sidebar slide (#18)

**Files:**
- Modify: `apps/web/src/components/reader/chrome-styles.ts`, `BarZone.tsx`, `ReaderView.tsx`, `components/sidebar/Sidebar.tsx`
- Create: `apps/web/src/components/reader/use-presence.ts`
- Modify: `apps/web/e2e/sidebar.spec.ts` (or the auto-hide spec in `reader.spec.ts`; reuse its way of waiting out the 3 s)

**Interfaces:**
- Produces:
  - `chrome-styles.ts`: `FADE` stays for the ambient text and the tints. Add `SLIDE = "transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none"` (Tailwind 4's `translate-*` sets the CSS `translate` property, which is why it's named in the transition list). Add `export const CHROME_MOTION_MS = 200`.
  - `BarZone`: the bar layer uses `SLIDE`. Hidden: top → `-translate-y-full opacity-0`, bottom → `translate-y-full opacity-0`. The zone gets `overflow-hidden`, so a sliding bar never draws over the page.
  - `usePresence(open: boolean, exitMs: number): { mounted: boolean; leaving: boolean }`. When `open` turns false it keeps `mounted` for `exitMs` with `leaving: true`, then unmounts. When `open` turns true during leaving, it cancels the timer (Review Focus 4). It uses `exitMs = 0` when `matchMedia("(prefers-reduced-motion: reduce)")` matches. Use a timer, not `transitionend`, because `transitionend` never fires when nothing transitions (reduced motion, or a hidden tab).
  - `ReaderView`: an overlay sidebar renders while `presence.mounted` and gets `leaving`. A pinned one stays as today: `sidebarShown &&`, instant (Decision 5).
  - `Sidebar({ overlay, leaving }: { overlay: boolean; leaving?: boolean })`: overlay classes add `SLIDE starting:-translate-x-full` (enter, via `@starting-style`). When it's leaving or auto-hidden, `-translate-x-full opacity-0 pointer-events-none`. While leaving it is also `inert`. When leaving starts with focus inside, call `focusBook()` (Review Focus 5). The backdrop keeps `FADE` and fades out while leaving.

- [ ] **Step 1: Write failing e2e tests** in `sidebar.spec.ts`:
  - `bars slide out`: unpin, wait until hidden. The top bar layer's computed `translate` is `0px -48px` and the bottom one's is `0px 48px`. `transition-property` contains `translate`, and `transition-duration` is `0.2s`.
  - `overlay sidebar slides out and unmounts`: open the overlay, click "Hide sidebar". At once `sidebar` is still attached, with the `inert` attribute; within 1 s it is detached.
  - `reopen during exit` (Review Focus 4): close, and reopen within 50 ms. After 500 ms the sidebar is attached, visible and not `inert`.
  - `focus leaves a closing sidebar` (Review Focus 5): Tab into the sidebar, press Escape. `document.activeElement` is the `book-area`, and Space raises the page count.
  - `reduced motion`: `page.emulateMedia({ reducedMotion: "reduce" })`. Bar `transition-duration` is `0s`, and after "Hide sidebar" the sidebar is detached on the next frame.
- [ ] **Step 2: Run** `pnpm e2e sidebar.spec.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm e2e sidebar.spec.ts reader.spec.ts` and the full suite. Expected: PASS, including the existing auto-hide and "hiding doesn't move the text" tests. Record a short trace or 3 screenshots during a slide (0, 100, 200 ms) and look at them: the bar moves and never covers page text.
- [ ] **Step 5: Commit** `feat(web): bars and the overlay sidebar slide in and out`.

---

### Task 8: Walkthrough and docs

**Files:**
- Modify: `apps/web/e2e/walkthrough.spec.ts`, `docs/feedback/ui-feedback.md` (mark #13–#18 **Done (PR #…)**, like batches 1–2), `CLAUDE.md` (Gotchas: `PAGE_MARGIN_BLOCK`; the bookmark window uses `endCharOffset`; `usePresence` and why the pinned sidebar doesn't animate)

- [ ] **Step 1: Extend the walkthrough** with one step per item: the taller page (#13), the 48 px marker (#14), the count rising by 0/1 over 20 turns (#15), coloured group headings (#16), switching modes with the two buttons (#17), and the bars sliding while hidden (#18). Refresh its screenshots.
- [ ] **Step 2: Run** the full suite, the full `pnpm e2e`, and `E2E_PROD=1 pnpm e2e`. Expected: PASS, except the known prod CSP nonce failure (it fails at the Phase 1 head too; name it in the report, don't hide it). Check that `grep -r "__readerTest" apps/web/.next/static` finds nothing.
- [ ] **Step 3: Commit** `docs: UI feedback batch 3 done; walkthrough covers it`.
