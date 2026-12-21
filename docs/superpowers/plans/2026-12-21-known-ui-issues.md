# Known UI Issues (from Batch 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the six "Known UI issues (from batch 3)" in `docs/todo.md`: a top bar that doesn't fit a phone, a Go back pill that reads like page text, bar tint that drops before the backdrop finishes fading, screens that overlap by a line, focus lost after closing the sidebar with reduced motion, and a pressed state that's too subtle.

**Architecture:** Same layering as before. The UI reaches foliate only through the `Reader` interface. Responsive layout uses Tailwind breakpoints (CSS), not a JS width check: CSS is right on the first paint and can't cause a hydration mismatch. Pure logic gets Vitest tests. UI behaviour gets Playwright tests plus a screenshot that a person looks at.

**Tech Stack:** Next.js 16, React 19, Tailwind 4, shadcn/ui on Base UI, zustand, foliate-js (pinned submodule), Vitest, Playwright.

**Spec:** `docs/todo.md` → "Known UI issues (from batch 3)" (the six items, which are the source of truth), plus `docs/superpowers/specs/2026-12-17-reader-web-design.md` §3 for the toolbar layout. Each task ticks its todo item and updates any `CLAUDE.md` gotcha it changes, in the same commit.

## Guidance

Follows `docs/superpowers/anthropic-guidance.md` (re-checked 2026-12-21). Scope: these six items only. The test-debt items in `todo.md` are a separate plan.

## Owner decisions needed (this plan uses the defaults below until the owner answers)

1. **Top bar on a phone (Task 1).** At 390×844 the bar needs 518 px. **Default:** below 768 px (the existing `NARROW_QUERY`), hide the "1 page / 2 pages" toggle, because it does nothing there (two pages need a 900 px area). Move A− / % / A+ into the Aa menu as a "Text size" row, and shrink "← Library" to an icon with `aria-label="Library"`. From 768 px up, nothing changes. *Alternative:* a "⋯" overflow menu holding everything that doesn't fit. That's more general, but it adds a menu, and one more tap for text size.
2. **Go back pill (Task 2).** Any spot over the page hides some text for up to 5 s; that's the trade-off for a pill. **Default:** keep it at the bottom centre and give it an inverted surface (`bg-foreground text-background`, like a toast), so it clearly reads as a control on top of the page and not as a line of text. *Alternative:* move it into the bottom bar zone, where it covers no text but competes with the slider and the `8/500` count.
3. **Pressed cue (Task 6).** **Default:** a pressed toolbar button gets a 1.5 px ring in `--foreground` (≥ 3:1 against the bar in both themes, WCAG 1.4.11), on top of today's tint. It applies to the shared `TOOLBAR_ICON_BUTTON`, so the bookmark toggle gets the ring too (it's `aria-pressed` when the page is bookmarked). *Alternative:* a filled accent background (`bg-primary text-primary-foreground`). It's louder, and it's the same look the 1/2-pages segmented control uses for "selected".

## Global Constraints

- Branch from `main` (all of batches 1–3 are merged). One branch and one draft PR per task, stacked, because Tasks 1, 3 and 6 touch the top bar and `chrome-styles.ts`: `ui/18-narrow-top-bar`, `ui/19-go-back-pill`, `ui/20-bar-tint`, `ui/21-screen-overlap`, `ui/22-sidebar-focus`, `ui/23-pressed-cue`. **Ask the owner before the first commit.** Approval from earlier runs doesn't carry over. Never merge.
- Before reporting a task done, run the full `pnpm typecheck && pnpm lint && pnpm test` plus the task's e2e spec, and paste the output. After any `pnpm e2e`, check `git status` for rewritten screenshots and commit or revert them on purpose.
- foliate-js is imported only inside `apps/web/src/lib/reader/foliate/`. Page keys stay in `page-keys.ts`.
- The bars hide without resizing the book area. Motion is `CHROME_MOTION_MS` (200 ms), and instant under `prefers-reduced-motion`.
- Contrast: text ≥ 4.5:1, and non-text state cues ≥ 3:1, in both themes.
- UI copy is English. Labels that specs find stay the same: "Smaller text", "Larger text", "Appearance", "Instant Copy", "Instant Highlight", "Go back", "Dismiss". "Library" stays the link's accessible name.

## Review Focus

1. **Rotating a phone or resizing across 768 px** with the Aa menu open, or at a text size already set. Expected: the text-size value is the same in the bar and in the menu (one source, `useReaderSettings`), and nothing is duplicated in the accessibility tree at a given width. E2E in Task 1.
2. **Closing the sidebar, then reopening it within 200 ms** (Task 3). Expected: the bar tint goes back to full with the backdrop, with no stuck half-tint. E2E in Task 3.
3. **A bookmark exactly at the boundary between two screens** (Task 4). Expected: the marker shows on exactly one of them. E2E in Task 4.
4. **Reduced motion and closing by Escape**, not only by the "Hide sidebar" button (Task 5). Expected: focus lands on the book both ways. E2E in Task 5.
5. **Pressed cue in dark mode while the bars are dimmed** by the overlay backdrop (Task 6). Expected: the cue is still visible. Screenshot in Task 6.

---

### Task 1: The top bar fits a phone

**Files:**
- Modify: `apps/web/src/components/reader/TopBar.tsx`, `LayoutControls.tsx`, `AppearanceMenu.tsx`
- Test: `apps/web/e2e/reader.spec.ts`, `apps/web/e2e/appearance.spec.ts`

**Interfaces:**
- Produces: `export function TextSizeControl(): JSX.Element` (A− / % / A+ group, extracted from `LayoutControls.tsx`), rendered in the bar (wrapped `max-md:hidden`) and in the Aa menu (wrapped `md:hidden`). There's one `data-testid="text-size"` per visible copy. Specs scope it with the bar or the menu.

- [ ] **Step 1: Write the failing e2e test** `reader.spec.ts › "top bar fits a 390 px phone"`. At 390×844, every visible button and link in `top-bar` has `box.x >= 0 && box.x + box.width <= 390`, and the bar has no horizontal overflow (`scrollWidth <= clientWidth`).
- [ ] **Step 2: Write the failing e2e test** `appearance.spec.ts › "text size lives in the Aa menu on a phone"`. At 390×844, open "Appearance" and press "Larger text" in the menu: the menu's `%` shows 110 % and the book re-lays out. Then resize to 1260×766: the bar's `text-size` shows 110 % (Review Focus 1), and the menu no longer has a visible "Larger text".
- [ ] **Step 3: Run both.** Expected: FAIL (the controls are off-screen, and there's no "Larger text" in the menu).
- [ ] **Step 4: Implement** Owner decision 1: extract `TextSizeControl`, hide the page-layout group and the bar copy of the text size with `max-md:hidden`, render the menu copy with `md:hidden`, and make "Library" icon-only below `md` (keep the visible text from `md` up, so the accessible name stays "Library").
- [ ] **Step 5: Run** both tests, the whole `reader.spec.ts` and `appearance.spec.ts`, and the full suite. Expected: PASS. Take screenshots `ui-18-top-bar-phone-light.png` / `-dark.png` at 390×844, plus one with the Aa menu open, and look at them: nothing is clipped, and the title still shows at least a few characters.
- [ ] **Step 6: Commit** `feat(web): top bar fits a phone; text size moves to the Aa menu`.

---

### Task 2: Go back pill reads as a control

**Files:**
- Modify: `apps/web/src/components/reader/GoBackPill.tsx` (class list only)
- Test: `apps/web/e2e/reader.spec.ts` (the Go back describe block)

- [ ] **Step 1: Write the failing e2e test** `"Go back pill stands out from the page"`. After a sidebar jump, the pill's computed `background-color` differs from `book-area`'s parent `main` background, and the pill text's contrast on the pill background is ≥ 4.5:1 (use the helper in `e2e/pixels.ts` if it has one, otherwise compute it from the two `rgb()` values in the test), in light and dark.
- [ ] **Step 2: Run it.** Expected: FAIL (today both use `bg-reading`).
- [ ] **Step 3: Implement** Owner decision 2: `bg-foreground text-background`, no border. Give the ✕ a hover background that stays visible on the inverted surface (`hover:bg-background/15`), and make the focus ring visible on it (`focus-visible:ring-background`).
- [ ] **Step 4: Run** the Go back tests and the full suite. Expected: PASS. Refresh `ui-07-go-back*.png`. Take `ui-19-pill-dark.png` and look at it next to the light one.
- [ ] **Step 5: Commit** `fix(web): Go back pill on an inverted surface so it isn't read as page text`.

---

### Task 3: Bar tint fades with the backdrop

**Files:**
- Modify: `apps/web/src/components/reader/reader-context.tsx`, `ReaderView.tsx`, `BarZone.tsx`, `TopBar.tsx`, `BottomBar.tsx`
- Test: `apps/web/e2e/sidebar.spec.ts`

**Interfaces:**
- Produces: `sidebar.leaving: boolean` on `ReaderContextValue` (from `sidebarPresence.leaving`, overlay only). `BarZone` keeps `dimmed: boolean` (mount the tint) and adds `tintShown: boolean`. The bars pass `dimmed = sidebar.overlay && (sidebar.open || sidebar.leaving)` and `tintShown = sidebar.open && chrome.visible`, so the tint stays mounted and fades out over the same 200 ms `FADE` as the backdrop.

- [ ] **Step 1: Write the failing e2e test** `sidebar.spec.ts › "bar tint fades out with the backdrop"` (normal motion). Open the overlay sidebar, click "Hide sidebar", and in the same `page.evaluate` frame read whether `bar-zone-tint` and `sidebar-backdrop` exist. Expected: both exist. After 300 ms, expect both to be gone. Add Review Focus 2: close, reopen within 100 ms, wait 300 ms, and the tint's computed `opacity` is `1`.
- [ ] **Step 2: Run it.** Expected: FAIL (the tint is gone in the first frame).
- [ ] **Step 3: Implement** the context field and the `BarZone` prop. The tint's opacity class reads `tintShown`, not `visible`.
- [ ] **Step 4: Run** `pnpm e2e sidebar.spec.ts` and the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `fix(web): bar tint fades out with the sidebar backdrop`.

---

### Task 4: Screens don't overlap (bug, find the cause first)

**Files:**
- Modify: `apps/web/src/lib/reader/foliate/foliate-reader.ts` (`onRelocate`, the `localEnd` line), only after Step 2
- Test: `apps/web/e2e/page-count.spec.ts` (`walkScreens`), `apps/web/e2e/bookmarks.spec.ts`

- [ ] **Step 1: Add the continuity check to `walkScreens`:** `expect(prevEnd, "screen i ends where screen i+1 starts").toBeLessThanOrEqual(r.charOffset)`. Run `MEASURE=1 pnpm e2e page-count.spec.ts`. Expected: FAIL at 390×844, 140 %. Record every overlap (chars, turn, the two screens' offsets) for all five cases.
- [ ] **Step 2: Find the cause; don't fix yet.** For one overlapping screen, log foliate's `detail.range` end node, its text, and the `getBoundingClientRect()` of the last character against the page's visible box. Hypothesis to confirm or reject: foliate's visible range includes a line that is only partly on screen. Write the evidence (values, which line) into the PR description. If the cause is something else, stop and report it to the owner before changing anything.
- [ ] **Step 3: Write the failing e2e test** `bookmarks.spec.ts › "a bookmark at a screen boundary shows on one screen only"` (Review Focus 3). At 390×844, 140 %: bookmark the screen, read its `charOffset`, then turn back and forward over the boundary. The marker shows on exactly one of the two screens.
- [ ] **Step 4: Implement the fix at the cause found in Step 2.** If the hypothesis holds: `localEnd` = the end of the last character whose rect lies fully inside the page's visible box (inside `foliate/`, using the iframe's own `Range`, not `instanceof`). If that can't be measured, report back. Don't clamp the end to the next screen's start: the reader can't know that start without turning the page.
- [ ] **Step 5: Run** `MEASURE=1 pnpm e2e page-count.spec.ts`, `pnpm e2e bookmarks.spec.ts` and the full suite. Expected: PASS, with 0 overlaps in all five cases. Paste the annotations.
- [ ] **Step 6: Commit** `fix(web): a screen's end is its last fully visible character`. Update the "Bookmark window" gotcha in `CLAUDE.md`.

---

### Task 5: Focus returns to the book after closing the sidebar with reduced motion

**Files:**
- Modify: `apps/web/src/components/sidebar/Sidebar.tsx`
- Test: `apps/web/e2e/sidebar.spec.ts` (next to the reduced-motion test at ~line 255)

- [ ] **Step 1: Write the failing e2e tests** with `emulateMedia({ reducedMotion: "reduce" })`: open the overlay sidebar, focus "Hide sidebar" with Tab, press Enter. `book-area` is focused, and Space turns the page (`charOffset` grows). Add a second test that closes with Escape (Review Focus 4).
- [ ] **Step 2: Run them.** Expected: FAIL (focus is on `<body>`). Log `document.activeElement` to confirm.
- [ ] **Step 3: Implement.** In `Sidebar`, move focus to the book when the panel unmounts while it holds focus: a `useLayoutEffect` cleanup that checks `panelRef.current?.contains(document.activeElement)` and calls `focusBook()`. It runs before React removes the DOM node, so it covers both reduced motion (no `leaving` phase) and normal motion. Keep the existing `leaving` effect.
- [ ] **Step 4: Run** `pnpm e2e sidebar.spec.ts` and the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `fix(web): closing the sidebar with reduced motion keeps focus on the book`.

---

### Task 6: A pressed state you can see

**Files:**
- Modify: `apps/web/src/components/reader/chrome-styles.ts` (`TOOLBAR_ICON_BUTTON`)
- Test: `apps/web/e2e/appearance.spec.ts`

- [ ] **Step 1: Write the failing e2e test** `"pressed toolbar button has a ≥ 3:1 cue"`. For "Instant Highlight" (pressed) in light and dark, read its computed `box-shadow` / `outline` colour and the bar background, and assert a contrast ≥ 3:1.
- [ ] **Step 2: Run it.** Expected: FAIL (about 1.15:1 today).
- [ ] **Step 3: Implement** Owner decision 3: add `aria-pressed:ring-[1.5px] aria-pressed:ring-foreground` to `TOOLBAR_ICON_BUTTON`. Check that `focus-visible:ring-3` still wins when a pressed button has keyboard focus.
- [ ] **Step 4: Run** the test and the full suite. Expected: PASS. Take screenshots `ui-23-pressed-light.png`, `-dark.png` and `-dark-dimmed.png` (overlay sidebar open, Review Focus 5) and look at them, including the bookmark toggle.
- [ ] **Step 5: Commit** `feat(web): stronger pressed state for toolbar toggles`.
