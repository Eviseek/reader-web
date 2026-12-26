# Todo

Technical debt and known issues. Owner UI feedback lives in `docs/feedback/ui-feedback.md`.

## Tests: fewer hard-coded values

- [ ] **One place for the UI names the specs use.** The same labels are repeated in many specs: "Hide sidebar" (12×), "Instant Copy" (11×), "Appearance" (11×), "Next page" (6×), "Instant Highlight" (6×), plus test ids like `book-area`, `sidebar` and `book-card` (13–15× each). Add `e2e/ui.ts` with small locator helpers, for example `ui.instantCopy(page)` → `page.getByRole("button", { name: "Instant Copy" })`, and use them everywhere.
  - Keep the text **written out in the test helper**. Don't import it from the app's components. A test that reads its labels from the app only checks the app against itself, and wouldn't notice an accidental rename. Finding elements by role and visible name is also how users and screen readers find them (Playwright's recommended locator style).
- [ ] **Import internal constants from the app instead of copying them.** `"reader-settings-v1"` is written out 21× in the specs, while the app exports it as `SETTINGS_KEY` (`src/lib/settings.ts`). Unlike UI text, this is an implementation detail, so the test should follow the app. Add a `seedSettings(page, partial)` helper next to it, because most of those 21 uses seed settings through an init script.
- [ ] **Named viewports.** Sizes like `390×844` (5×), `1260×766`, `1800×720`, `1920×1080` and `768×1024` are repeated, each with an unwritten meaning (phone, the owner's window, tablet). Put them in `e2e/viewports.ts` (`PHONE`, `OWNER_WINDOW`, `TABLET_PORTRAIT`, …).
- [ ] **Colours from the theme, not `rgb()` literals.** 15 `rgb(...)` values across appearance, bookmarks, search, reader and walkthrough specs. Read them from `THEME_COLORS` or the CSS tokens (as the `--reading` drift test already does), so a palette change touches one file.
- [ ] **Replace fixed sleeps with waits on a condition.** 56 `waitForTimeout` calls, 37 of them in `reader.spec.ts`. A fixed sleep is too short on a slow machine and wastes time on a fast one. Wait for the thing itself (`expect.poll`, `toHaveAttribute`, a page-count change). The final review's example: walkthrough step 10 could wait on foliate's `renderer.page` instead of 700 ms.

## Tests: production run

- [ ] **`E2E_PROD=1` tests the dev server whenever one is running.** `playwright.config.ts` has `reuseExistingServer: !process.env.CI` on port 3000. Give the production run its own port and `reuseExistingServer: false`.
- [ ] **Skip hook-dependent specs in production.** On a real production build ~60 specs fail while waiting for `window.__readerTest`, which production removes on purpose. Mark them (e.g. `test.skip(!!process.env.E2E_PROD, "needs the test hook")`) so the production run is green and meaningful. The old "known CSP nonce failure" passes in a real production build.

## Known UI issues (from batch 3)

- [x] **Top bar is wider than a phone.** At 390×844 the controls need 518 px, so Smaller text, Larger text and Appearance are off-screen. Idea: move the text-size buttons into the Appearance menu on narrow screens. **Done (`ui/18-mobile-bars`): below 768 px the reader has its own mobile top and bottom bars (feedback #19–#20).**
- [x] **Go back pill covers text.** With the bottom band gone (#13), the pill sits over the last 1–2 lines for up to 5 s. Lift it, or give it a background so the text under it isn't mistaken for page text. **Done (`ui/21-go-back-pill`): the pill has an inverted surface (`bg-foreground text-background`) at the bottom centre.**
- [x] **Bar tint vs. backdrop.** When the overlay sidebar closes, the two 48 px bar strips lose their dimming at once while the page dimming fades over 200 ms. Pass the sidebar's "leaving" state to the bars' `dimmed`. **Done (`ui/22-bar-tint`): the bar tint fades out with the backdrop.**
- [ ] **Screens can overlap.** One screen's `endCharOffset` can be past the next screen's start, so a bookmark in the overlap shows its marker on both screens. Task 6 of the mobile plan measured the causes at 390×844 and rejected the "end at the last fully visible line" idea:
  - **(A) Wide caption blocks (5 of 6 overlaps, at 100 % and 140 % text).** Chapter caption blocks are 470–550 px wide in a 362 px column. They push the *next* screen's start 26–62 chars early.
  - **(B) A trailing `<br>` after a caption (~30 chars).** Its zero-width rect is reported on the earlier screen.
  - Candidate fixes, waiting for the owner: `max-width: 100%` on blocks in `bookCss` (for A); computing the screen start ourselves; a text-only end for B. Then add the continuity check to `walkScreens`.
- [ ] **Check on a real phone: a very fast flick under 10 px.** It could both snap a page (the paginator's velocity) and fire a tap, so the page turns twice.
- [x] **Reduced motion: focus after closing the sidebar.** With reduced motion, closing the overlay sidebar while focus is inside it leaves focus on `<body>` instead of the book. Space still turns the page; call `focusBook()` from `close` when the panel holds focus. **Done (`ui/24-sidebar-focus`): closing the sidebar by button or Escape, with or without reduced motion, puts focus on the book.**
- [x] **Pressed state of Instant Copy / Instant Highlight is subtle.** It's a light background tint (about 1.15:1 against the bar) plus an icon colour change. Consider a stronger cue. **Done (`ui/25-pressed-cue`): a pressed toolbar button also gets a 1.5 px `--foreground` ring (≥ 3:1).**
