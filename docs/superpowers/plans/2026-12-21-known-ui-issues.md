# Known UI Issues (from Batch 3) + Mobile Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give phones their own reader layout (feedback batch 4, #19–#23), and fix the other five "Known UI issues (from batch 3)" in `docs/todo.md`: a Go back pill that reads like page text, bar tint that drops before the backdrop finishes fading, screens that overlap by a line, focus lost after closing the sidebar with reduced motion, and a pressed state that's too subtle. The mobile layout replaces the sixth todo item ("Top bar is wider than a phone").

**Architecture:** Same layering as before. The UI reaches foliate only through the `Reader` interface. Phone vs. desktop is chosen in JS with the existing `useIsNarrow()` (`(max-width: 767px)`) in `ReaderView`, which renders either the mobile bars or today's `TopBar`/`BottomBar`/`Sidebar`.
- *Why JS and not CSS `md:hidden`:* CSS would put both layouts in the DOM, so `data-testid`s like `bookmark-toggle` and `page-count` would exist twice and break Playwright's strict locators.
- *No hydration problem:* `ReaderScreen` first renders after the book loads from IndexedDB, on the client.

Pure logic gets Vitest tests. UI behaviour gets Playwright tests plus a screenshot that a person looks at.

**Tech Stack:** Next.js 16, React 19, Tailwind 4, shadcn/ui on Base UI, zustand, foliate-js (pinned submodule), Vitest, Playwright, lucide-react icons.

**Spec:** `docs/feedback/ui-feedback.md` batch 4 (#19–#23, with the reference picture `docs/feedback/img/mobile-bottom-bar-reference.png`), and `docs/todo.md` → "Known UI issues (from batch 3)". Desktop layout: `docs/superpowers/specs/2026-12-17-reader-web-design.md` §3. Each task ticks its todo or feedback item, and updates any `CLAUDE.md` gotcha it changes, in the same commit.

## Guidance

Follows `docs/superpowers/anthropic-guidance.md` (re-checked 2026-12-21). Scope: #19–#23 and the five other batch-3 todo items only. The test-debt items in `todo.md` are a separate plan.

## Owner decisions

**Settled by the owner on 2026-12-21:**
- Mobile means a viewport below 768 px.
- Top bar: Bookmark, Highlight, Copy, then ✕ on the right, which closes both bars. No back arrow and no title.
- Bottom bar: four icons.
  - ☰ opens a **full-page** contents view: the book, the chapters, search, and the Chapters / Highlights / Bookmarks tabs at the bottom.
  - Theme, Progress and "A" open panels by **expanding the bottom bar upward**. Nothing slides in from the side.
- Theme panel: a "Color" title and pills for Light and Dark.
- Progress panel: the count pill and the slider. No arrows, and ‹ › are dropped on mobile.
- Reading settings panel: a text-size slider and a horizontal row of font pills.
- No Go back pill on mobile.
- Bars hidden on mobile (#23): the chapter title at the top left and the `x/x` count at the bottom right, both smaller than now, in the same grey. Nothing else.
- Taps and swipes (#22): tap left = back, tap right = forward, swipe turns pages. Tapping the middle toggles both bars. Tapping the top zone shows them, the bottom zone doesn't. ✕ hides them.

**Answered by the owner on 2026-12-21** (the numbers are what the tasks refer to):

0. **Tap zones and auto-hide on mobile (Task 3): yes.** The left 30 % of the page goes back, the right 30 % goes forward, and the middle 40 % toggles the bars. Auto-hide is off on mobile: the bars change only through taps and ✕. Desktop keeps its 3 s auto-hide. With a panel open, a middle tap closes the panel and hides the bars.
1. **The count on mobile (Task 1): not in either bar.** The `x/x` count shows only in the progress panel and, with the bars hidden, in the bottom-right corner (#23).
2. **Library on mobile (Task 1): no Library link** anywhere in the mobile reader. Leaving the book is the browser's or the phone's back gesture.
3. **Theme pills (Task 2): a pill is always selected.** If the saved theme is "system", the pill for the theme it currently resolves to (Light or Dark) shows as selected. Picking a pill saves that theme explicitly.
4. **Go back pill on desktop (Task 4): OK.** It gets an inverted surface (`bg-foreground text-background`, like a toast) at the bottom centre.
5. **Pressed cue (Task 8): OK.** A pressed toolbar button gets a 1.5 px ring in `--foreground` (≥ 3:1 against the bar in both themes, WCAG 1.4.11), on top of today's tint. It applies to the shared `TOOLBAR_ICON_BUTTON`, so the bookmark toggle gets the ring too.

6. **How faint the hidden-bar chapter and count are (#23, Task 1): just smaller, no extra fading.** They already use the muted grey (`text-muted-foreground`), so they stay that colour at full opacity and only get smaller: 11 px (today 12 px). Text contrast stays ≥ 4.5:1 (WCAG 1.4.3). Desktop keeps today's look (chapter centred, 12 px).

## Global Constraints

- **Branches:** branch from `main` (all of batches 1–3 are merged). One branch and one draft PR per task, stacked, because several tasks touch the bars and `chrome-styles.ts`:
  - `ui/18-mobile-bars`, `ui/19-mobile-panels`, `ui/20-mobile-taps`, `ui/21-go-back-pill`, `ui/22-bar-tint`, `ui/23-screen-overlap`, `ui/24-sidebar-focus`, `ui/25-pressed-cue`.
  - **Ask the owner before the first commit.** Approval from earlier runs doesn't carry over. Never merge.
- **Checks:** before reporting a task done, run the full `pnpm typecheck && pnpm lint && pnpm test` plus the task's e2e spec, and paste the output. After any `pnpm e2e`, check `git status` for rewritten screenshots and commit or revert them on purpose.
- **foliate-js** is imported only inside `apps/web/src/lib/reader/foliate/`. Page keys stay in `page-keys.ts`.
- **Desktop** (768 px and up) must look and behave exactly as today, except where Tasks 4, 5 and 8 change it. Existing desktop specs stay green unchanged.
- **The book area never resizes when chrome changes.** The mobile bar zones keep their 48 px height. An expanded bottom bar and the full-page contents view overlay the page. Motion is `CHROME_MOTION_MS` (200 ms), and instant under `prefers-reduced-motion`.
- **Panel surface:** the expanded bottom bar uses the bar's own `bg-reading` surface with no seam. Pills and the slider track are tints of `--foreground`, not a new palette.
- **Touch targets** on mobile are at least 44×44 px (WCAG 2.5.5).
- **Contrast:** text ≥ 4.5:1, and non-text state cues ≥ 3:1, in both themes.
- **Copy:** UI copy is English.
  - Panel titles: "Color", "Text size", "Font".
  - Accessible names: "Bookmark this page", "Instant Highlight", "Instant Copy", "Hide bars", "Contents", "Close contents", "Theme", "Progress", "Reading settings", "Library" (desktop only), "Go back", "Dismiss", "Page" (the slider thumb).

## Review Focus

0. **A tap that is really a text selection, a link, or a tap on a highlight** (Task 3). Expected: a long-press selection still copies or highlights and turns no page; a link still follows; nothing toggles the bars. E2E in Task 3.
1. **Rotating a phone, or resizing across 768 px, with a panel or the contents view open.** Expected: the layout switches cleanly, nothing stays orphaned, and the settings (text size, font, theme) are the same on both sides. E2E in Tasks 1 and 2.
2. **Bringing the bars back after ✕ on a touch screen.** Expected: a tap on the top zone shows them again (the bottom zone doesn't, #22), and that tap doesn't also press the button that appears under the finger (the existing tap guard). E2E in Task 1.
3. **Closing the sidebar, then reopening it within 200 ms** (Task 5). Expected: the bar tint goes back to full with the backdrop, with no stuck half-tint. E2E in Task 5.
4. **A bookmark exactly at the boundary between two screens** (Task 6). Expected: the marker shows on exactly one of them. E2E in Task 6.
5. **Reduced motion and closing by Escape**, not only by the "Hide sidebar" button (Task 7). Expected: focus lands on the book both ways. E2E in Task 7.
6. **Pressed cue in dark mode while the bars are dimmed** by the overlay backdrop. Expected: the cue is still visible. Screenshot in Task 8.

---

### Task 1: Mobile bars and the full-page contents view (#19, #20 ☰, #21, #23)

**Files:**
- Create: `apps/web/src/components/reader/MobileTopBar.tsx`, `apps/web/src/components/reader/MobileBottomBar.tsx`, `apps/web/src/components/sidebar/SidebarContent.tsx`, `apps/web/src/components/sidebar/MobileContents.tsx`
- Modify: `ReaderView.tsx` (pick the layout by `narrow`; no pill when `narrow`), `use-auto-hide.ts` and `src/lib/reader/idle-chrome.ts` (add `hideNow`), `src/components/sidebar/Sidebar.tsx` (its body moves to `SidebarContent`; desktop unchanged)
- Test: `apps/web/e2e/mobile.spec.ts` (new), `src/lib/reader/idle-chrome.test.ts`

**Interfaces:**
- **Produces:**
  - `chrome.hideNow(): void`: hides the bars at once, in the same state the 3 s timer reaches. A later poke from a bar zone shows them again.
  - `ReaderContextValue.narrow: boolean`.
  - `export type MobilePanel = "theme" | "progress" | "settings"`. `MobileBottomBar` takes `panel: MobilePanel | null` and `onPanel(p: MobilePanel | null): void`.
  - `MobileBottomBar` renders the open panel's content **inside the bar, above the icon row**, so the bar expands upward. The zone keeps its 48 px place in the layout; the expanded part is absolutely positioned above it and overlays the page, with no seam. It grows with `SLIDE`. Task 1 builds this shell with an empty slot per panel; Task 2 fills the slots.
  - `SidebarContent({ onJump })`: the book header, search and the tab body, with the Chapters / Highlights / Bookmarks tabs at the bottom. Used by the desktop `Sidebar` and by `MobileContents`.
- **Mobile top bar**, left to right: `BookmarkButton`, `SelectModeButtons` (Highlight, then Copy, as the owner listed them), and ✕ ("Hide bars", calls `chrome.hideNow()`) on the right.
- **Mobile bottom bar**, four equal columns:
  - ☰ `List` ("Contents", `aria-expanded`)
  - ☀ `Sun` ("Theme", `aria-expanded`)
  - a slider glyph, `SlidersHorizontal` or a custom one ("Progress", `aria-expanded`)
  - `Type`/"A" ("Reading settings", `aria-expanded`)

  A panel's button shows the accent colour while its panel is open. Opening any panel, or the contents view, closes the others.
- **`MobileContents`** (opened by ☰): a full-screen layer over the reader (`fixed inset-0`, `bg-reading`, `role="dialog"`, `aria-modal`, named "Contents").
  - A header row has ✕ ("Close contents") on the right. There's no Library link (Owner decision 2). `SidebarContent` fills the rest, with its tabs pinned at the bottom.
  - A jump closes it and focuses the book. Escape closes it.
  - It traps focus while open, and returns focus to ☰ on close.
  - On mobile the left `Sidebar` is not rendered at all.

- [ ] **Step 1: Write the failing unit test** `idle-chrome.test.ts › "hideNow hides at once and a poke shows again"`.
- [ ] **Step 2: Write the failing e2e tests** in `mobile.spec.ts` at 390×844:
  - **Top bar:** exactly the four controls listed above, in that order, and no "Library", title, "1 page", "Smaller text" or "Appearance".
  - **Bottom bar:** exactly "Contents", "Theme", "Progress" and "Reading settings", and no "Previous page" or "Next page".
  - **✕:** hides both bars, and a `fingerTap` on the top zone brings them back without pressing a button (Review Focus 2).
  - **Contents:** "Contents" opens a full-screen dialog (its box equals the viewport) with the chapter list and the three tabs at the bottom, and no "Library" link. The `sidebar` testid is absent. A chapter click jumps, closes the dialog and focuses `book-area`. Escape closes it.
  - **Panels:** "Theme", "Progress" and "Reading settings" each toggle `aria-expanded`, and only one is open at a time. An open panel's bottom edge touches the icon row, and the book area's size doesn't change.
  - **No pill:** a chapter jump shows **no** `go-back-pill` (#21).
  - **Resize:** resizing to 1260×766 with the contents view open shows today's desktop bars and sidebar, with nothing orphaned (Review Focus 1).
  - **Touch targets:** every bar control is ≥ 44×44.
  - **No count in the bars (Owner decision 1):** with the bars shown and no panel open, no `x/x` text is visible in either bar.
  - **Bars hidden (#23):** `ambient-chapter` is in the top-left corner (its box's left edge is within 24 px of the book area's left edge, and the text is left-aligned). `ambient-page` is in the bottom-right corner. Both are 11 px in `text-muted-foreground` at full opacity, and both reach ≥ 4.5:1 contrast against `--reading` in light and dark (Owner decision 6). Nothing else is visible in either zone.
- [ ] **Step 3: Run them.** Expected: FAIL.
- [ ] **Step 4: Implement** `hideNow`, `SidebarContent` (and move the desktop `Sidebar` onto it), `MobileContents`, the two mobile bars with the expanding shell, the layout switch and the no-pill rule in `ReaderView`, and the mobile ambient styles (a `variant` on the two `ambient` blocks; desktop unchanged).
- [ ] **Step 5: Run** `pnpm test`, `pnpm e2e mobile.spec.ts`, then the whole e2e suite. Desktop specs must pass unchanged. Specs that already run at 390×844 may need their locators moved to the mobile controls; list each one you change in the report. Expected: PASS. Take screenshots `ui-18-mobile-light.png` / `-dark.png` at 390×844, `ui-18-contents-light.png` / `-dark.png`, and `ui-18-hidden-light.png` / `-dark.png` (bars hidden), then look at them next to the reference picture.
- [ ] **Step 6: Commit** `feat(web): mobile bars and full-page contents`. Tick "Top bar is wider than a phone" in `todo.md`, and mark #19, #21 and #23 done in `ui-feedback.md`.

---

### Task 2: Mobile theme, progress and reading-settings panels (#20)

**Files:**
- Create: `apps/web/src/components/reader/PillRadioGroup.tsx`, `ThemePanel.tsx`, `ProgressPanel.tsx`, `ReadingSettingsPanel.tsx`
- Modify: `MobileBottomBar.tsx` (fill the three slots), `BottomBar.tsx` (move the slider's jump-and-hold logic into `useSliderJump()`, which both bars use), `AppearanceMenu.tsx` (export `FONTS` and `THEMES`)
- Test: `apps/web/e2e/mobile.spec.ts`

**Interfaces:**
- **Consumes:** `MobilePanel`, `panel` / `onPanel` and the expanding shell from Task 1. `FONT_STACKS`, `TEXT_SIZE`, `useReaderSettings`.
- **Produces:**
  - `useSliderJump(): { shown: number; total: number; onValueChange(v: number): void; onValueCommitted(v: number): void }`, taken from the desktop `BottomBar` with its behaviour unchanged (it holds the target page until the reader moves).
  - `PillRadioGroup({ label, options, value, onChange })`, where `options: { id: string; label: string; style?: CSSProperties }[]` and `value: string | null`. It renders one horizontally scrolling row of pills, `role="radiogroup"` named by `label`, and each pill is `role="radio"` with `aria-checked`. The selected pill is filled and the others are outlined. Arrow keys move between pills (radio group pattern), and the selected pill scrolls into view on open.
- **Theme panel:**
  - A "Color" title, then a `PillRadioGroup` named "Color" with **Light** and **Dark**.
  - Picking one sets both `useReaderSettings().theme` and next-themes, as the desktop menu does.
  - One pill is always checked: a saved "system" theme checks the pill for its resolved theme (Owner decision 3).
- **Progress panel:**
  - The count in a rounded pill (`142 / 192`, `data-testid="page-count"`).
  - Then a tall rounded slider track whose thumb is a circle showing the percent (`74%`, from `charOffset / totalChars`, rounded).
  - No arrow buttons.
- **Reading settings panel:**
  - A "Text size" title, then a slider from `TEXT_SIZE.min` to `TEXT_SIZE.max` in `TEXT_SIZE.step` steps. It has a small "A" at the left end, a large "A" at the right end, and the value (`110%`).
  - A "Font" title, then a `PillRadioGroup` named "Font" with the five fonts, each pill drawn in its own typeface.
- **While a panel is open:** the chrome is held up (`useChromeHold("panel:" + panel, open)`). Escape, or tapping its button again, closes it.

- [ ] **Step 1: Write the failing e2e tests** at 390×844:
  - **Theme:** the panel shows "Color" and exactly two radios, "Light" and "Dark". Picking "Dark" checks it and turns the app and the book dark. With the theme saved as "system" and the phone in dark mode (`emulateMedia({ colorScheme: "dark" })`), opening the panel shows "Dark" checked.
  - **Reading settings:**
    - ArrowRight on the "Text size" slider gives 110 %, and the book re-lays out.
    - Picking the "Georgia" pill makes it `aria-checked`, and the book's font changes.
    - The pill row scrolls sideways (`scrollWidth > clientWidth`) while the page doesn't.
    - Resizing to 1260×766 shows 110 % in the desktop bar and Georgia checked in the Aa menu (Review Focus 1).
  - **Progress:**
    - The panel shows the count pill and the slider. The thumb's text is the percent, and its `aria-valuetext` is "Page N of M".
    - Keying the slider to the middle jumps the book, and the pill shows the target page.
  - **All panels:** the bars don't auto-hide while a panel is open, and Escape closes it.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** `useSliderJump` and use it in `BottomBar` (desktop behaviour unchanged). Then build `PillRadioGroup`, `ThemePanel`, `ProgressPanel` and `ReadingSettingsPanel`.
- [ ] **Step 4: Run** `pnpm e2e mobile.spec.ts`, the desktop bottom-bar specs, and the full suite. Expected: PASS. Take screenshots of each panel (`ui-19-theme-*`, `ui-19-progress-*`, `ui-19-settings-*`, light and dark), and look at them next to `docs/feedback/img/mobile-bottom-bar-reference.png`.
- [ ] **Step 5: Commit** `feat(web): mobile theme, progress and reading-settings panels`. Mark #20 done in `ui-feedback.md`.

---

### Task 3: Mobile taps and swipes (#22)

**Files:**
- Modify: `src/lib/reader/reader.ts` (a `tap` event), `src/lib/reader/foliate/foliate-reader.ts` (detect taps inside the book iframe), `ReaderView.tsx` (map taps to turns or chrome; auto-hide off when `narrow`), `use-auto-hide.ts` and `src/lib/reader/idle-chrome.ts` (`show()`, `toggle()`), `BarZone.tsx` (a `revealOnTap` prop; the bottom zone passes `false` on mobile)
- Create: `src/lib/reader/tap-zones.ts` + `tap-zones.test.ts`
- Test: `apps/web/e2e/mobile.spec.ts`

**Interfaces:**
- **Consumes:** `chrome.hideNow()`, `narrow` and `MobilePanel` from Tasks 1–2.
- **Produces:**
  - `Reader.on(e: "tap", h: (e: TapEvent) => void)`, with `TapEvent = { x: number }`: the tap's x as a fraction (0–1) of the **book area's** width, not the iframe's. In paginated mode the iframe is many columns wide, so convert through its `frameElement` rect.
  - When a tap counts: pointerup within 500 ms of pointerdown, moving under 10 px. It must not count while a selection is up, or on a link or highlight. This is detected inside `foliate/`, next to the existing selection `pointerup` handler, because the iframe's pointer events never reach the page.
  - `tapAction(x: number): "prev" | "next" | "chrome"` in `tap-zones.ts`, with the Owner decision 0 bounds: `x < 0.3` → prev, `x > 0.7` → next, otherwise chrome.
  - `chrome.show()` and `chrome.toggle()` next to `hideNow()`.
- **In `ReaderView`, on mobile only:** "prev" / "next" call `reader.prev()` / `reader.next()`, which keeps the serialized turns. "chrome" toggles the bars, and first closes an open panel. Desktop ignores `tap` (unchanged).
- **Swipe:** foliate's paginator already turns pages on a horizontal swipe (`#onTouchStart` / `#onTouchEnd` → `snap`). Keep it and don't re-implement it. A swipe must not also fire a tap (the 10 px rule).

- [ ] **Step 1: Write the failing unit tests** `tap-zones.test.ts`: `tapAction(0.1)` → "prev", `0.29` → "prev", `0.3` → "chrome", `0.5` → "chrome", `0.7` → "chrome", `0.71` → "next", `0.95` → "next".
- [ ] **Step 2: Write the failing e2e tests** in `mobile.spec.ts` at 390×844, with touch (`hasTouch: true`, CDP `fingerTap` as the tap-guard tests do):
  - **Turning:** a tap at 15 % of the book area's width goes back one screen (`charOffset` drops), and a tap at 85 % goes forward. A swipe right-to-left goes forward.
  - **Bars:** with the bars shown, a middle tap hides both. A second middle tap shows both.
  - **Zones:** with the bars hidden, a tap on the top zone shows both, but a tap on the bottom zone doesn't. ✕ hides both.
  - **Auto-hide off:** the bars stay up for 5 s with no input.
  - **Panels:** with "Progress" open, a middle tap closes the panel and hides the bars.
  - **Not a tap (Review Focus 0):** a long-press selection highlights text and turns no page, and the bars don't toggle.
  - **Desktop:** at 1260×766, a click in the book changes nothing.
- [ ] **Step 3: Run them.** Expected: FAIL.
- [ ] **Step 4: Implement** `tapAction`, the `tap` event in `foliate/`, `show()` / `toggle()`, auto-hide off on mobile, the mapping in `ReaderView`, and `revealOnTap={false}` on the mobile bottom zone.
- [ ] **Step 5: Run** `pnpm test`, `pnpm e2e mobile.spec.ts`, and the full suite. Expected: PASS. Update the "Auto-hide" gotcha in `CLAUDE.md`: on mobile the bars change only through taps and ✕, and taps come from the `tap` event in `foliate/`.
- [ ] **Step 6: Commit** `feat(web): mobile tap zones and swipe turn pages and toggle the bars`. Mark #22 done in `ui-feedback.md`.

---

### Task 4: Go back pill reads as a control

**Files:**
- Modify: `apps/web/src/components/reader/GoBackPill.tsx` (class list only)
- Test: `apps/web/e2e/reader.spec.ts` (the Go back describe block)

- [ ] **Step 1: Write the failing e2e test** `"Go back pill stands out from the page"`, at 1260×766 (desktop only; mobile has no pill). After a sidebar jump, the pill's computed `background-color` differs from `book-area`'s parent `main` background, and the pill text's contrast on the pill background is ≥ 4.5:1 (use the helper in `e2e/pixels.ts` if it has one, otherwise compute it from the two `rgb()` values in the test), in light and dark.
- [ ] **Step 2: Run it.** Expected: FAIL (today both use `bg-reading`).
- [ ] **Step 3: Implement** Owner decision 4: `bg-foreground text-background`, no border. Give the ✕ a hover background that stays visible on the inverted surface (`hover:bg-background/15`), and make the focus ring visible on it (`focus-visible:ring-background`).
- [ ] **Step 4: Run** the Go back tests and the full suite. Expected: PASS. Refresh `ui-07-go-back*.png`. Take `ui-21-pill-dark.png` and look at it next to the light one.
- [ ] **Step 5: Commit** `fix(web): Go back pill on an inverted surface so it isn't read as page text`.

---

### Task 5: Bar tint fades with the backdrop

**Files:**
- Modify: `apps/web/src/components/reader/reader-context.tsx`, `ReaderView.tsx`, `BarZone.tsx`, `TopBar.tsx`, `BottomBar.tsx`
- Test: `apps/web/e2e/sidebar.spec.ts`

**Interfaces:**
- Produces: `sidebar.leaving: boolean` on `ReaderContextValue` (from `sidebarPresence.leaving`, overlay only). `BarZone` keeps `dimmed: boolean` (mount the tint) and adds `tintShown: boolean`. The bars pass `dimmed = sidebar.overlay && (sidebar.open || sidebar.leaving)` and `tintShown = sidebar.open && chrome.visible`, so the tint stays mounted and fades out over the same 200 ms `FADE` as the backdrop.

- [ ] **Step 1: Write the failing e2e test** `sidebar.spec.ts › "bar tint fades out with the backdrop"` (normal motion). Open the overlay sidebar, click "Hide sidebar", and in the same `page.evaluate` frame read whether `bar-zone-tint` and `sidebar-backdrop` exist. Expected: both exist. After 300 ms, expect both to be gone. Add Review Focus 3: close, reopen within 100 ms, wait 300 ms, and the tint's computed `opacity` is `1`.
- [ ] **Step 2: Run it.** Expected: FAIL (the tint is gone in the first frame).
- [ ] **Step 3: Implement** the context field and the `BarZone` prop. The tint's opacity class reads `tintShown`, not `visible`.
- [ ] **Step 4: Run** `pnpm e2e sidebar.spec.ts` and the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `fix(web): bar tint fades out with the sidebar backdrop`.

---

### Task 6: Screens don't overlap (bug, find the cause first)

**Files:**
- Modify: `apps/web/src/lib/reader/foliate/foliate-reader.ts` (`onRelocate`, the `localEnd` line), only after Step 2
- Test: `apps/web/e2e/page-count.spec.ts` (`walkScreens`), `apps/web/e2e/bookmarks.spec.ts`

- [ ] **Step 1: Add the continuity check to `walkScreens`:** `expect(prevEnd, "screen i ends where screen i+1 starts").toBeLessThanOrEqual(r.charOffset)`. Run `MEASURE=1 pnpm e2e page-count.spec.ts`. Expected: FAIL at 390×844, 140 %. Record every overlap (chars, turn, the two screens' offsets) for all five cases.
- [ ] **Step 2: Find the cause; don't fix yet.** For one overlapping screen, log foliate's `detail.range` end node, its text, and the `getBoundingClientRect()` of the last character against the page's visible box. Hypothesis to confirm or reject: foliate's visible range includes a line that is only partly on screen. Write the evidence (values, which line) into the PR description. If the cause is something else, stop and report it to the owner before changing anything.
- [ ] **Step 3: Write the failing e2e test** `bookmarks.spec.ts › "a bookmark at a screen boundary shows on one screen only"` (Review Focus 4). At 390×844, 140 %: bookmark the screen, read its `charOffset`, then turn back and forward over the boundary. The marker shows on exactly one of the two screens.
- [ ] **Step 4: Implement the fix at the cause found in Step 2.** If the hypothesis holds: `localEnd` = the end of the last character whose rect lies fully inside the page's visible box (inside `foliate/`, using the iframe's own `Range`, not `instanceof`). If that can't be measured, report back. Don't clamp the end to the next screen's start: the reader can't know that start without turning the page.
- [ ] **Step 5: Run** `MEASURE=1 pnpm e2e page-count.spec.ts`, `pnpm e2e bookmarks.spec.ts` and the full suite. Expected: PASS, with 0 overlaps in all five cases. Paste the annotations.
- [ ] **Step 6: Commit** `fix(web): a screen's end is its last fully visible character`. Update the "Bookmark window" gotcha in `CLAUDE.md`.

---

### Task 7: Focus returns to the book after closing the sidebar with reduced motion

**Files:**
- Modify: `apps/web/src/components/sidebar/Sidebar.tsx`
- Test: `apps/web/e2e/sidebar.spec.ts` (next to the reduced-motion test at ~line 255)

- [ ] **Step 1: Write the failing e2e tests** with `emulateMedia({ reducedMotion: "reduce" })` at 1260×766 with the sidebar unpinned (the overlay sidebar is desktop-only now): open the overlay sidebar, focus "Hide sidebar" with Tab, press Enter. `book-area` is focused, and Space turns the page (`charOffset` grows). Add a second test that closes with Escape (Review Focus 5).
- [ ] **Step 2: Run them.** Expected: FAIL (focus is on `<body>`). Log `document.activeElement` to confirm.
- [ ] **Step 3: Implement.** In `Sidebar`, move focus to the book when the panel unmounts while it holds focus: a `useLayoutEffect` cleanup that checks `panelRef.current?.contains(document.activeElement)` and calls `focusBook()`. It runs before React removes the DOM node, so it covers both reduced motion (no `leaving` phase) and normal motion. Keep the existing `leaving` effect.
- [ ] **Step 4: Run** `pnpm e2e sidebar.spec.ts` and the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `fix(web): closing the sidebar with reduced motion keeps focus on the book`.

---

### Task 8: A pressed state you can see

**Files:**
- Modify: `apps/web/src/components/reader/chrome-styles.ts` (`TOOLBAR_ICON_BUTTON`)
- Test: `apps/web/e2e/appearance.spec.ts`

- [ ] **Step 1: Write the failing e2e test** `"pressed toolbar button has a ≥ 3:1 cue"`. For "Instant Highlight" (pressed) in light and dark, read its computed `box-shadow` / `outline` colour and the bar background, and assert a contrast ≥ 3:1.
- [ ] **Step 2: Run it.** Expected: FAIL (about 1.15:1 today).
- [ ] **Step 3: Implement** Owner decision 5: add `aria-pressed:ring-[1.5px] aria-pressed:ring-foreground` to `TOOLBAR_ICON_BUTTON`. Check that `focus-visible:ring-3` still wins when a pressed button has keyboard focus.
- [ ] **Step 4: Run** the test and the full suite. Expected: PASS. Take screenshots `ui-25-pressed-light.png`, `-dark.png` and `-dark-dimmed.png` (overlay sidebar open, Review Focus 6) and look at them, including the bookmark toggle.
- [ ] **Step 5: Commit** `feat(web): stronger pressed state for toolbar toggles`.
