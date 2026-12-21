# UI Feedback (Batches 1–2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the owner's 12 UI feedback items to the Phase 1 reader: a cleaner reading view (no side arrows, one background, no near-black), more page-turn keys, a bottom bar with a slider, readable highlights, a bookmark marker on the page, bookmarks grouped by chapter, a "Go back" pill after jumps, and bars that auto-hide.

**Architecture:** Same layering as Phase 1: the UI talks to foliate only through the `Reader` interface, and pure logic (key mapping, grouping, idle timer, colour checks) gets its own small modules with Vitest tests. UI behaviour gets Playwright e2e tests plus a screenshot that a person looks at. Positions are still Locators plus character offsets; page numbers are only for display.

**Tech Stack:** Next.js 16, React 19, Tailwind 4, shadcn/ui on Base UI (`@base-ui/react`), next-themes, zustand, foliate-js (pinned submodule), Vitest + jsdom, Playwright.

**Spec:** `docs/feedback/ui-feedback.md` (items #1–#12, the source of truth for this plan) and `docs/superpowers/specs/2026-12-17-reader-web-design.md` (§3, §10). Several tasks change rules in the design spec; each task edits the spec lines it changes in the same commit.

## How this plan follows Anthropic's current guidance

Checked on 2026-12-18 against `code.claude.com/docs/en/best-practices` and `code.claude.com/docs/en/common-workflows` (neither page shows a last-updated date).

- **"Give Claude a check to run."** Every task ends with a check that passes or fails: a Vitest test, a Playwright test, and for visual tasks a screenshot next to the reference (`docs/screenshot.png`). The docs name "A browser screenshot next to the mockup" as a check.
- **Ask for evidence.** A task is done only when its report includes the command, its output, and the screenshot path. No "should work".
- **Plan, then build in a fresh session.** The guidance is to write the spec/plan down, then "start a fresh session to build from it". Run `/clear` between tasks if you execute natively.
- **Small, testable increments.** Nine tasks, one PR each, each runs the full check suite.
- **Independent review.** A fresh reviewer (subagent or `/code-review`) checks each diff against `ui-feedback.md`: "report gaps that affect correctness and skip style".
- **A clear scope.** The feedback file says "More items to come". This plan covers items #1–#12 only. New items get their own plan, so this one doesn't drift.

## Owner decisions (2026-12-18)

1. **Sidebar colour in dark mode:** `#262626`, the value measured from `docs/screenshot.png` (the feedback estimated `#2b2b2b`).
2. **Top bar colour:** the same as the page (`#1f1f1f` dark / `#fbf8f3` light), so it looks seamless. **No separator line** under the top bar or above the bottom bar.
3. **Bottom bar layout, one row:** `‹ │ 8/500 · Chapter I. │ ━━━●━━━━━━ │ ›`. The count and chapter sit at a fixed width on the left, and the slider fills the rest.
4. **Slider jumps also offer "Go back":** yes.
5. **Hidden mode (#8):**
   - **What stays visible:** only the chapter name (in the empty top-bar space), the book content, and the page count `8/500` in the lower-right corner (in the empty bottom-bar space). The bars' space stays reserved.
   - **The unpinned sidebar** fades out too (it stays open in settings, not closed) and comes back together with the bars. There's no left-edge zone for the sidebar: the top and bottom zones are enough.
   - **What brings the bars back:** moving the mouse **into the top-bar or bottom-bar area**. Moving over the page does **not** bring them back, and neither do page-turn keys.

## Global Constraints

- Branch from `phase1/task-13-final` (PRs #1–#13 are still open and stacked). One branch and one PR per task, stacked: `ui/01-page-keys` … `ui/09-walkthrough`. **Confirm with the owner before the first commit.**
- Before reporting any task done, run the full `pnpm typecheck && pnpm lint && pnpm test` and the task's e2e spec. Paste the output.
- foliate-js is imported only inside `apps/web/src/lib/reader/foliate/`. New reader behaviour goes through the `Reader` interface.
- Never store positions as page numbers. The slider and "Go back" navigate with `{ charOffset }` or a `Locator`.
- Page-count format everywhere in the reader footer: `8/500` (no "p.", no "of"). Sidebar lists keep `p. 8`.
- Page-turn keys (#2, #9): next = `ArrowRight`, `ArrowDown`, `PageDown`, `Space`. Previous = `ArrowLeft`, `ArrowUp`, `PageUp`. All are on, with no setting. Key re-binding is Phase 2+ and is **not** built here.
- Timings: "Go back" pill **5000 ms**. The bars hide **3000 ms** after the pointer leaves the top-bar and bottom-bar areas, or 3000 ms after unpinning if it isn't in them. In hidden mode, only pointer activity inside those two areas (or keyboard focus entering a bar) brings the bars back.
- Colours. Dark: reading view `#1f1f1f`, sidebar `#262626` (see Decision 1). Light: reading view `#fbf8f3` (= `THEME_COLORS.light.background`). No reader surface in dark mode may be darker than `#1f1f1f`.
- Highlight text keeps its normal colour. Text over a highlight must have contrast ≥ 4.5:1 in both themes (WCAG AA).
- The bars hide **without resizing the book area**. A resize re-paginates, which can move the reading position (known Phase 1 drift).
- UI copy is English: "Go back", "Previous page", "Next page", "Remove bookmark".
- Use `prefers-reduced-motion`: fades and slides become instant.
- **Out of scope:** tap/click page-turn zones on the page (a click in the text selects text, and #1 says "if we keep those", and none exist today), a key-bindings setting, and collapsible bookmark groups. foliate's built-in touch swipe stays as it is.

## Review Focus

1. **Space while a button or link has focus.** After clicking a sidebar entry, focus stays on that button. Without care, Space re-activates the button (and jumps again) instead of turning the page. Expected: after any sidebar or slider jump, focus moves to the book area, so Space turns the page. Elsewhere, Space on a focused button still presses that button. Tests in Task 1 (unit) and Task 7 (e2e).
2. **Arrow keys inside controls.** With the slider, a dropdown menu or the sidebar tabs focused, the arrows must move that control, not turn the page. Tests in Task 1 (unit) and Task 4 (e2e, slider).
3. **Auto-hide while the user is busy, and touch screens.** The bars must not hide while a menu or dialog is open, while the pointer rests on a bar, or while focus is inside a bar (keyboard users). On touch there's no hover, so a tap in the top-bar or bottom-bar area must bring the bars back. Without that, a touch user could never get them back. While hidden, the faded overlay sidebar and its backdrop must not catch clicks meant for the page. Tests in Task 8.
4. **Hiding must not move the text.** The book area's size and the current page are the same before and after the bars hide. Test in Task 8.
5. **Several jumps in a row.** Jump A → jump B while the pill is still up → "Go back" returns to where reading was before A, not to A. A failed jump shows no pill. Tests in Task 7.

---

### Task 1: Page-turn keys and no side arrows (#1, #2, #9)

**Files:**
- Create: `apps/web/src/lib/reader/page-keys.ts`, `apps/web/src/lib/reader/page-keys.test.ts`
- Modify: `apps/web/src/components/reader/ReaderView.tsx` (keydown effect; delete `PageArrow` and its two uses; book area `inset-x-12 sm:inset-x-14` → `inset-x-0`; the `areaWidth` comment about gutters)
- Modify: `apps/web/e2e/reader.spec.ts` and any spec that clicks the "Next page"/"Previous page" side arrows (`grep -rn "Next page\|Previous page" apps/web/e2e`). Use the keyboard there until Task 4 brings back buttons with the same labels.
- Modify: design spec §3 "Arrows on screen and keyboard" line.

**Interfaces:**
- Produces:
  - `type PageTurn = "next" | "prev"`
  - `const DEFAULT_PAGE_KEYS: Readonly<Record<string, PageTurn>>`. Keys are `KeyboardEvent.key` values. Space is `" "`.
  - `function pageTurnFor(e: Pick<KeyboardEvent, "key" | "shiftKey" | "altKey" | "ctrlKey" | "metaKey" | "defaultPrevented" | "target">, keys?: Readonly<Record<string, PageTurn>>): PageTurn | null`

`pageTurnFor` returns null when any of these is true:
- the event is `defaultPrevented`;
- a modifier is held (Shift extends selections);
- the target is a text field or `contentEditable`;
- the target is inside `[role=slider], [role=menu], [role=menuitem], [role=menuitemradio], [role=tab], [role=listbox], [role=dialog]`;
- the key is Space and the target is inside `button, a[href], [role=button]`.

Use duck-typed `target.closest?.(…)`, not `instanceof`: forwarded iframe events cross realms (CLAUDE.md).

- [ ] **Step 1: Write the failing tests** in `page-keys.test.ts`, using jsdom elements as targets:
  - `maps all defaults`: each of `ArrowRight, ArrowDown, PageDown, " "` → `"next"`, and each of `ArrowLeft, ArrowUp, PageUp` → `"prev"`, with `target = document.body`.
  - `ignores other keys`: `"a"`, `"Enter"` → `null`.
  - `ignores modifiers`: `ArrowRight` with `shiftKey` (and with ctrl, alt, meta) → `null`.
  - `ignores typing targets`: an `<input>`, a `<textarea>`, a contentEditable div → `null`.
  - `leaves controls their arrows`: a `<div role="slider">` and a child of `role="menu"` with `ArrowRight` → `null`.
  - `space presses a focused button`: a `<button>` with `" "` → `null`; the same button with `ArrowRight` → `"next"`.
  - `defaultPrevented wins` → `null`.
- [ ] **Step 2: Run** `pnpm --filter web exec vitest run src/lib/reader/page-keys.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement `page-keys.ts`.** Replace the body of the `onKey` handler in `ReaderView` with `const turn = pageTurnFor(e); if (!turn) return; (turn === "next" ? next : prev)(); e.preventDefault();`. Delete `isTyping` (now in `pageTurnFor`) and `PageArrow`.
- [ ] **Step 4: Add an e2e test** `reader.spec.ts › "all page keys turn pages"`. Starting from page ≥ 20: ArrowDown, Space and PageDown each raise the footer page by ≥ 1; ArrowUp lowers it. The same works after clicking into the book text (iframe forwarding). Also assert `page.getByRole("button", { name: "Next page" })` has count 0 (#1).
- [ ] **Step 5: Run** the unit test, `pnpm e2e reader.spec.ts`, then the full `pnpm typecheck && pnpm lint && pnpm test`. Expected: all PASS. Take a screenshot `e2e/__screenshots__/ui-01-no-arrows.png` and look at it: no chevrons beside the page.
- [ ] **Step 6: Commit** `feat(web): arrows, Space and Page keys turn pages; remove side arrows`.

---

### Task 2: One reading-view colour, no near-black (#3, #5)

**Files:**
- Modify: `apps/web/src/app/globals.css`. Add `--reading` in `:root` (`#fbf8f3`) and `.dark` (`#1f1f1f`), and map it in `@theme inline` as `--color-reading`. In `.dark`, raise `--background` to `#1f1f1f`, and set `--card`, `--popover`, `--sidebar` to `#262626`, so the library isn't near-black either.
- Modify: `ReaderView.tsx` (root `bg-background` → `bg-reading`), `TopBar.tsx` (`bg-reading`, and remove `border-b border-border/60`: Decision 2, seamless), `Footer.tsx` (`bg-reading`; Task 4 replaces this file), `Sidebar.tsx` (`bg-card … dark:bg-neutral-800` → `bg-sidebar text-sidebar-foreground`).
- Create: `apps/web/src/lib/reader/foliate/styles.test.ts` (or extend it if it exists).
- Modify: design spec §3 "Warm paper look" line: add the dark values.

**Interfaces:**
- Produces: the Tailwind colour `reading` (`bg-reading`), used by Tasks 4, 7 and 8.
- Consumes: `THEME_COLORS` from `foliate/styles.ts`. This stays the source of truth for the iframe page colour.

- [ ] **Step 1: Write a failing drift test** `styles.test.ts › "app reading colour equals the book page colour"`. It reads `src/app/globals.css` with `fs`, extracts `--reading` from the `:root` block and from the `.dark` block, and asserts they equal `THEME_COLORS.light.background` and `THEME_COLORS.dark.background` (case-insensitive). Why: the page colour exists in two languages (CSS and TS). This test stops the two from drifting apart, which would show as a visible band (#5).
- [ ] **Step 2: Run it.** Expected: FAIL (`--reading` missing).
- [ ] **Step 3: Implement** the CSS and class changes listed above.
- [ ] **Step 4: Add an e2e test** `appearance.spec.ts › "dark reading view has one colour and no near-black"`. In dark theme, read the computed `background-color` of the reader root, the top bar (`header`) and the footer, and assert all equal `rgb(31, 31, 31)`. The sidebar equals `rgb(38, 38, 38)`. Repeat in light: all three equal `rgb(251, 248, 243)`.
- [ ] **Step 5: Run** the full suite and the appearance spec. Take a dark screenshot `ui-02-dark.png` at 1800×900 with the sidebar pinned and page 20 open, the same view as `docs/screenshot.png`. Put the two side by side and describe the difference in the report. Expected: no `#0a0a0a` anywhere, and no band between the page and the footer.
- [ ] **Step 6: Commit** `feat(web): one reading-view colour; dark theme without near-black`.

---

### Task 3: Highlights tint the background only (#10)

**Files:**
- Modify: `apps/web/src/lib/reader/foliate/styles.ts` (`HIGHLIGHT`)
- Create: `apps/web/src/lib/color.ts`, `apps/web/src/lib/color.test.ts`
- Create: `apps/web/e2e/pixels.ts` (helper)
- Modify: `apps/web/e2e/highlights.spec.ts`; design spec, Global Constraints line about the highlight colour.

**Why this approach:** foliate draws highlights as an SVG layer *on top of* the text. In dark mode it uses `#8a6d1f` at 0.55 opacity with the `normal` blend mode, which paints over the glyphs. Measured in `docs/screenshot.png`: text `#e8e6e3` turns into `#b5a477` under a highlight. The fix uses a blend mode that cannot change the text:
- `lighten` in dark mode. The highlight colour is darker than the text on every channel, so text pixels keep their colour, and only the dark page background lightens to the highlight colour.
- `darken` in light mode, the mirror case.

Alternative considered: the CSS Custom Highlight API (`::highlight()`), which colours only the background natively. It's cleaner, but it means replacing foliate's overlayer for highlights inside the iframe. That's a much bigger change for the same visible result.

**Interfaces:**
- Produces:
  - `function relativeLuminance(hex: string): number`
  - `function contrastRatio(a: string, b: string): number` (WCAG 2.x formula)
  - `HIGHLIGHT = { light: { color: "#fbe7a1", opacity: "1", blendMode: "darken" }, dark: { color: "#5a4a1f", opacity: "1", blendMode: "lighten" } }`. `#5a4a1f` is the colour the owner already sees today, so the highlight looks the same, with the text kept intact.

- [ ] **Step 1: Write failing tests**:
  - `color.test.ts`: `contrastRatio("#000000", "#ffffff")` ≈ 21 (to 2 dp); `contrastRatio("#ffffff", "#ffffff")` = 1.
  - In `styles.test.ts`, for each theme:
    - `contrastRatio(THEME_COLORS[t].text, HIGHLIGHT[t].color) >= 4.5`;
    - in dark, every RGB channel of `HIGHLIGHT.dark.color` is ≤ the same channel of `THEME_COLORS.dark.text` (this is what makes `lighten` keep the text);
    - in light, every channel of `HIGHLIGHT.light.color` is ≥ the same channel of `THEME_COLORS.light.text`;
    - `blendMode` is `"lighten"` in dark and `"darken"` in light.
- [ ] **Step 2: Run them.** Expected: FAIL (no `color.ts`; blend modes differ).
- [ ] **Step 3: Implement** `color.ts` and the new `HIGHLIGHT`. `applyAppearance` already passes opacity and blend mode to the overlayer through CSS variables, so nothing else changes.
- [ ] **Step 4: Add an e2e pixel test.**
  - Helper: `e2e/pixels.ts` exports `extremes(page: Page, clip: {x,y,width,height}): Promise<{ brightest: [number,number,number]; darkest: [number,number,number] }>`. It takes `page.screenshot({ clip })`, passes the base64 to `page.evaluate`, decodes it there with `createImageBitmap`, and reads the pixels from a canvas. No new dependency.
  - Test `highlights.spec.ts › "highlighted text keeps its colour"`:
    - Highlight "truth universally acknowledged" (offset 29959, page 20).
    - Find the highlight's rect through the existing test hook (`drawn()`).
    - Dark: `brightest` is within ±20 per channel of `#e8e6e3`. Light: `darkest` is within ±20 of `#2b2622`.
- [ ] **Step 5: Run** the full suite and the highlights spec. Take screenshots `ui-03-highlight-dark.png` and `ui-03-highlight-light.png` and look at them: the text reads like the text around it.
  - **If the pixel test fails because the blend doesn't reach into the iframe in Chromium,** stop and report it with the screenshot. Don't switch approaches without the owner.
- [ ] **Step 6: Commit** `fix(web): highlights tint the background and keep the text colour`.

---

### Task 4: Bottom bar with page count, slider and ‹ › (#4, #12)

**Files:**
- Add: shadcn Slider (`pnpm --filter web dlx shadcn@latest add slider`). It is built on Base UI. Check its prop names in `node_modules/@base-ui/react` before you use them; don't write them from memory.
- Create: `apps/web/src/components/reader/BottomBar.tsx`. Delete `Footer.tsx`.
- Modify: `packages/shared/src/pages.ts` (+ test), `ReaderView.tsx` (render `<BottomBar />`), design spec §3 "Footer" line.
- Create: `apps/web/e2e/footer.ts` (one shared `currentPage` helper). Modify every spec that parses `p. N of` (`grep -rln "p\\\\. \|of \${TOTAL}" apps/web/e2e`: reader, sidebar, bookmarks, highlights, search, appearance, walkthrough) to use it.

**Interfaces:**
- Produces:
  - `pageStartOffset(map: PageMap, page: number): number` in `@reader/shared`. It returns `(clamp(page, 1, totalPages) - 1) * map.pageSize`.
  - `BottomBar` (no props; reads `useReaderContext()`). Test ids: `bottom-bar` (the bar), `page-count` (exactly `"{page}/{total}"`), `chapter-label`, `page-slider`. Buttons `aria-label="Previous page"` / `"Next page"`.
  - `ReaderContextValue` gains `jump(target: Locator | { charOffset: number } | { cfi: string }): Promise<void>`. For now it calls `reader.goTo` and then focuses the book area (Review Focus 1). Task 7 adds "Go back" to it. The sidebar's `jump` and `SearchPanel` switch to `context.jump`.
- Behaviour:
  - While dragging, the slider keeps a local `scrub` page. The count and chapter preview that page, and nothing navigates.
  - On commit (pointer release or a keyboard step), it calls `jump({ charOffset: pageStartOffset(map, page) })`.
  - Slider `min=1`, `max=totalPages`, `step=1`, `aria-label="Page"`, `aria-valuetext="Page 8 of 500"`.
  - ‹ › call `reader.prev()` / `reader.next()`.

- [ ] **Step 1: Write failing tests:**
  - `pages.test.ts`: `pageStartOffset(map, 1) === 0`; `pageStartOffset(map, 3) === 2 * PAGE_SIZE`; page 0 clamps to 0; page `total + 5` clamps to the last page's start; and `pageOf(map, pageStartOffset(map, n)) === n` for n = 1, 2, total.
  - e2e `reader.spec.ts › "bottom bar"`:
    - `page-count` matches `/^\d+\/489$/`, and `chapter-label` is visible;
    - clicking "Next page" raises the count, "Previous page" lowers it;
    - focus the slider and press `End` → count `489/489`;
    - focus the slider and press `ArrowLeft` once → the count drops by exactly 1. This shows the slider handled the key, not the page-turn handler (Review Focus 2).
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** `pageStartOffset`, `BottomBar` (layout per Decision 3, `bg-reading`, height `h-12`), the `jump` context function, and the e2e `currentPage` helper (parses `/^(\d+)\/(\d+)$/` from `page-count`). Update the old specs to use the helper.
- [ ] **Step 4: Run** the full unit suite and **all** e2e specs (this task touches 7 of them). Take a screenshot `ui-04-bottom-bar.png` and look at it.
- [ ] **Step 5: Commit** `feat(web): bottom bar with 8/500 count, page slider and prev/next`.

---

### Task 5: Bookmark marker on the page (#11)

**Files:**
- Create: `apps/web/src/components/reader/PageBookmarkMarker.tsx`
- Modify: `ReaderView.tsx` (render it inside `<main>`), `e2e/bookmarks.spec.ts`, design spec §3 bookmarks line.

**Interfaces:**
- Consumes: `bookmarks`, `relocate` and `toggleBookmark` from context, and `isPageBookmarked` (Phase 1).
- Produces: a `<button data-testid="page-bookmark-marker" aria-label="Remove bookmark">`. It renders only when `relocate && isPageBookmarked(bookmarks, relocate.charOffset)`.
  - It's a filled lucide `Bookmark` in `text-red-600 dark:text-red-400`, absolutely positioned at the top right of the book area (`top-0 right-6`, so it hangs from the page edge).
  - It's a sibling of the bars, not a child, so Task 8 hiding the bars leaves it visible.
  - The red has ≥ 3:1 contrast against `--reading` in both themes (WCAG 1.4.11, non-text contrast). Add this as one more assertion in `styles.test.ts` using `contrastRatio`, with the Tailwind hex values `#dc2626` and `#f87171`.

- [ ] **Step 1: Write a failing e2e test** `bookmarks.spec.ts › "marker shows on a bookmarked page and removes it"`:
  - The marker has count 0;
  - click `bookmark-toggle` → the marker is visible, and its bounding box is inside the book area's top-right quarter, below the top bar's bottom edge;
  - click the marker → the marker is gone, `bookmark-toggle` has `aria-pressed="false"`, and the Bookmarks tab is empty.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement** the marker and the contrast assertion.
- [ ] **Step 4: Run** the full suite and the bookmarks spec. Take screenshots `ui-05-marker-light.png` and `ui-05-marker-dark.png` in 2-page mode and look at them: the marker sits on the right page's corner.
- [ ] **Step 5: Commit** `feat(web): bookmark marker on the page corner`.

---

### Task 6: Bookmarks grouped by chapter (#7)

**Files:**
- Modify: `apps/web/src/lib/reader/bookmarks.ts` (+ `bookmarks.test.ts`), `components/sidebar/BookmarkList.tsx`, `e2e/bookmarks.spec.ts`.

**Interfaces:**
- Consumes: `bucketByToc` from `lib/reader/search-groups.ts` (the same TOC bucketing as search, so the two group the same way).
- Produces: `groupBookmarksByChapter(map: PageMap, bookmarks: Bookmark[]): { label: string; bookmarks: Bookmark[] }[]`.
  - The label is the TOC entry's label, or `"Beginning"` for `tocIndex === -1`.
  - Groups and their entries stay in book order.
- UI: each group is a `<section data-testid="bookmark-group">` with an `<h3>` (chapter, `text-xs text-muted-foreground`, own line) and the entries under it. An entry shows `p. N` and the snippet. The chapter moves out of the entry line. The remove × stays. Groups don't collapse (YAGNI).

- [ ] **Step 1: Write failing tests** in `bookmarks.test.ts`, with a 3-entry TOC map built in the test:
  - two bookmarks in chapter 1 and one in chapter 3 → 2 groups with labels from the TOC and sizes `[2, 1]`;
  - a bookmark before the first TOC entry → a group labelled `"Beginning"`, first;
  - empty → `[]`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** the function and the list markup.
- [ ] **Step 4: Add an e2e test** `bookmarks.spec.ts › "grouped by chapter"`. Bookmark a page in `Chapter I.` and a page in chapter 3 → two `bookmark-group`s whose headings are `Chapter I.` and `He rode a black horse. CHAPTER III.`. Run the full suite and the spec. Take a screenshot `ui-06-bookmark-groups.png` and look at it.
- [ ] **Step 5: Commit** `feat(web): bookmarks grouped under chapter headers`.

---

### Task 7: "Go back" pill after a jump (#6)

**Files:**
- Create: `apps/web/src/components/reader/GoBackPill.tsx`, `apps/web/src/lib/reader/go-back.ts`, `apps/web/src/lib/reader/go-back.test.ts`
- Modify: `ReaderView.tsx` (the `jump` from Task 4 records a return point; render the pill), `e2e/sidebar.spec.ts`.

**Interfaces:**
- Produces:
  - `type ReturnPoint = { locator: Locator; charOffset: number }`
  - `function nextReturnPoint(existing: ReturnPoint | null, pillVisible: boolean, here: ReturnPoint | null): ReturnPoint | null`. It keeps `existing` while the pill is still visible (Review Focus 5). Otherwise it returns `here`.
  - `GoBackPill({ onGoBack, onDismiss }: { onGoBack(): void; onDismiss(): void })`:
    - a `role="status"` pill, centred at the bottom of `<main>`, above the bottom bar;
    - a "Go back" button and an ✕ button `aria-label="Dismiss"`;
    - it auto-dismisses after 5000 ms, and the timer pauses while the pointer is over it or focus is inside it (WCAG 2.2.1, timing adjustable).
- Behaviour of `context.jump`:
  1. Compute `nextReturnPoint(…, here = relocate)`.
  2. Await `reader.goTo`.
  3. On success, show the pill. On failure, show no pill, and the error toast stays as it is.
- "Go back" calls `reader.goTo(returnPoint.locator)`, hides the pill and clears the point. Slider commits use `jump` too (Decision 4).

- [ ] **Step 1: Write failing unit tests** in `go-back.test.ts`: no existing point → `here`; existing point and pill visible → existing; existing point and pill hidden → `here`; `here` null → null.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** `go-back.ts`, `GoBackPill` and the `jump` changes.
- [ ] **Step 4: Add e2e tests** in `sidebar.spec.ts`:
  - `"go back returns to the reading place"`: on page ≥ 20, note the page; click the chapter-3 row → the pill is visible; click "Go back" → the page count equals the noted page and the pill is hidden.
  - `"two jumps go back to the first place"`: page P → chapter 3 → chapter 1 (while the pill is up) → "Go back" → page P.
  - `"pill disappears after 5 s and on ✕"`: visible at once, hidden within 6500 ms; jump again, click ✕ → hidden.
  - `"Space after a sidebar jump turns the page"` (Review Focus 1): jump, press Space → the page count rises by ≥ 1.
- [ ] **Step 5: Run** the full suite and the sidebar spec. Take a screenshot `ui-07-go-back.png` and look at it.
- [ ] **Step 6: Commit** `feat(web): Go back pill after sidebar and slider jumps`.

---

### Task 8: Bars auto-hide when the sidebar isn't pinned (#8)

**Files:**
- Create: `apps/web/src/lib/reader/idle-chrome.ts`, `apps/web/src/lib/reader/idle-chrome.test.ts`, `apps/web/src/components/reader/use-auto-hide.ts`
- Create: `apps/web/src/components/reader/BarZone.tsx`
- Modify: `ReaderView.tsx`, `TopBar.tsx`, `BottomBar.tsx`, `Sidebar.tsx` (fade class; the backdrop also fades), `e2e/reader.spec.ts`, design spec §3 sidebar/pin line.
- **No** change to `Reader` or `foliate-reader.ts`. The mouse over the page must not reveal anything, so pointer events from inside the book iframe aren't needed. (An earlier draft forwarded them; Decision 5 made that unnecessary.)

**Interfaces:**
- Produces:
  - `class IdleChrome { constructor(delayMs: number, onChange: (visible: boolean) => void); poke(): void; hold(reason: string, on: boolean): void; setEnabled(on: boolean): void; dispose(): void }`
    - Visible while disabled, while any hold is on, or within `delayMs` of the last `poke()`.
    - `onChange` fires only when visibility changes.
    - It's a plain class, so it can be tested with fake timers without React.
  - `useAutoHide(enabled: boolean): { visible: boolean; poke(): void; hold(reason: string, on: boolean): void }` wraps it.
  - `BarZone({ edge, visible, onActivity, onHold, ambient, children }: { edge: "top" | "bottom"; visible: boolean; onActivity(): void; onHold(on: boolean): void; ambient: ReactNode; children: ReactNode })`. It's the always-present area where a bar lives, `h-12`, `bg-reading`.
    - It **always** receives pointer events, even when the bar inside it is hidden. That makes it the "move the mouse here" target.
    - `pointerenter`, `pointermove` and `pointerdown` (taps on touch) call `onActivity`.
    - `pointerenter`/`pointerleave` call `onHold(true/false)`, so the bars stay while the pointer is in the zone.
    - `focusin`/`focusout` call `onHold`, so keyboard Tab into a bar reveals it.
    - It renders `children` (the bar) at `opacity-100` when `visible` and `opacity-0 pointer-events-none` when not, and `ambient` the other way round. Both use `transition-opacity duration-200 motion-reduce:transition-none`.
- Ambient content (Decision 5):
  - Top zone: `<p data-testid="ambient-chapter">` with the current chapter label (`tocEntryAt`), centred, `text-xs text-muted-foreground`, truncated.
  - Bottom zone: `<p data-testid="ambient-page">` with `8/500`, right-aligned in the lower-right corner, the same style.
- Wiring in `ReaderScreen`:
  - `enabled = !sidebarPinned`.
  - `poke` is called **only** from the two `BarZone`s, never from window or page pointer events, and never on keydown (page-turn keys don't reveal).
  - Holds:
    - `"zone-top"` / `"zone-bottom"`: the pointer or focus is in that zone;
    - `"menu"`: any open dropdown or dialog, via the menus' `onOpenChange`;
    - `"sidebar"`: the pointer or focus is inside the visible overlay sidebar.
- Hidden state:
  - The overlay sidebar **and its backdrop** get `opacity-0 pointer-events-none`. A faded backdrop must not swallow clicks on the page.
  - The sidebar comes back whenever the bars do.
  - Bars keep their layout space, so the book area doesn't resize (Review Focus 4).
  - The marker (Task 5) and the pill (Task 7) are not affected.

- [ ] **Step 1: Write failing tests** in `idle-chrome.test.ts` with `vi.useFakeTimers()`:
  - enabled → visible, then hidden after 3000 ms (`onChange(false)` called once);
  - `poke()` at 2000 ms → still visible at 4000 ms, hidden at 5000 ms;
  - `hold("zone-top", true)` → never hides; releasing the hold → hides 3000 ms later;
  - `setEnabled(false)` while hidden → visible at once, and it never hides;
  - `dispose()` clears the timer (no calls after it).
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** `IdleChrome`, `useAutoHide`, `BarZone` and the wiring. `TopBar` and `BottomBar` stop drawing their own borders (Decision 2) and are wrapped in a `BarZone`.
- [ ] **Step 4: Add e2e tests** in `reader.spec.ts › "auto-hide"`. Unless a test says otherwise, unpin the sidebar and park the mouse in the middle of the page first.
  - Wait 3500 ms →
    - the top bar and `bottom-bar` have CSS opacity `0`;
    - `ambient-chapter` is visible with the chapter label;
    - `ambient-page` is visible, matches `/^\d+\/489$/`, and its box is in the right half of the bottom zone;
    - the book area's bounding box equals the one before hiding.
  - Press ArrowRight → the page rises, the bars are still at opacity `0`, and `ambient-page` shows the new page.
  - `page.mouse.move` across the page (several points, none in the bar areas) → the bars stay at opacity `0`.
  - `page.mouse.move` into the top-bar area → both bars at opacity `1`, and the ambient labels at opacity `0`. Then into the bottom-bar area from hidden → the same.
  - Hidden, then click in the middle of the page → no navigation, the page count is unchanged, and the sidebar setting is still open (the faded backdrop didn't catch the click).
  - Tap: with `hasTouch`, `page.touchscreen.tap` in the bottom-bar area → the bars are visible.
  - Open the Aa menu, wait 3500 ms → still visible.
  - **Pinned:** wait 3500 ms → still visible, and the ambient labels are not shown.
  - Bookmark the page while unpinned, wait 3500 ms → the marker is still visible.
- [ ] **Step 5: Run** the full suite and the reader spec. Take screenshots `ui-08-hidden.png` and `ui-08-shown.png` in both themes and look at them. When hidden, only the chapter name at the top, the content, `8/500` at the lower right and the marker (if any) show.
- [ ] **Step 6: Commit** `feat(web): bars auto-hide after 3 s when the sidebar is unpinned`.

---

### Task 9: Walkthrough, docs and a production check

**Files:**
- Modify: `apps/web/e2e/walkthrough.spec.ts` (new format and features in the one-session path), `docs/feedback/ui-feedback.md` (mark #1–#12 done, with their PR numbers), `docs/phase-1-checklist.md` (strike the "Arrows on screen" and "p. X of N" lines, and point to this plan), `CLAUDE.md` (Gotchas: the `--reading` ↔ `THEME_COLORS` drift test; page keys live in `page-keys.ts`; reader pointer events are forwarded like keys).

- [ ] **Step 1: Extend the walkthrough:**
  - read with Space and ArrowDown;
  - scrub the slider;
  - "Go back";
  - bookmark → marker → grouped list;
  - unpin → bars hide;
  - dark highlight pixel check (reuse `e2e/pixels.ts`).
  - Refresh the walkthrough screenshots.
- [ ] **Step 2: Run** `pnpm typecheck && pnpm lint && pnpm test && pnpm e2e`, then `E2E_PROD=1 pnpm e2e`, then `grep -r "__readerTest" apps/web/.next/static` (it must print nothing). Paste all the output.
- [ ] **Step 3: Independent review.** Run `/code-review` (or a fresh reviewer subagent) on the whole stack against `docs/feedback/ui-feedback.md`: "report gaps that affect correctness and skip style". Fix what it confirms.
- [ ] **Step 4: Commit** `docs: UI feedback batches 1–2 done; walkthrough covers them`.
