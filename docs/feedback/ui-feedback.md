# UI feedback (owner, 2026-12-18)

Collected after Phase 1 (PRs #1–#13). Items #1–#12 are done (PRs #14–#22; the walkthrough e2e covers them). More items to come.

1. **No on-screen page arrows.** Remove the ‹ › arrows beside the page so the reading area stays clean. Turning pages works by keyboard (and click/tap or swipe, if we keep those). **Done (PR #14).**
2. **All four arrow keys turn pages by default.** → and ↓ go to the next page; ← and ↑ go to the previous one. Both pairs work at the same time, with no setting needed. **Space** also goes to the next page (see #9). **Done (PR #14).**
3. **Dark theme: no pure black.** Following the reference screenshot: **Done (PR #15).**
   - the sidebar is slightly *lighter* gray (about `#2b2b2b`),
   - the page/reading area is a darker gray (about `#1f1f1f`),
   - nothing is pure black (today the top bar and the area around the page are near-black).
   Values are estimated from the screenshot; check them against it.
4. **Footer page count:** show `8/500` instead of `p. 8 of 500`. Keep the chapter name next to it (decided). **Done (PR #17).**

## Batch 2

5. **One colour for the whole reading view.** The page and the area around it, including the page-number footer, share one background. No separate strip or band. **Done (PR #15).**
6. **"Go back" toast after a sidebar jump.** Jumping to a chapter (or another place) from the sidebar shows a "Go back" pill for 5 seconds, centred at the bottom of the reading area. Clicking it returns to where you were. It has an ✕ to dismiss it sooner. **Done (PR #20).**
7. **Bookmarks grouped by chapter in the sidebar.** The chapter name sits on its own line as a header, with that chapter's bookmarks listed under it (like search results). **Done (PR #19).**
8. **Chrome auto-hides when the sidebar isn't pinned.** After 3 s, hide everything except the pages: the top bar, the bottom bar (#12) and the unpinned sidebar. Moving the mouse brings them back. Turning pages with the keyboard does **not**. **Done (PR #21).**
   - The existing sidebar pin controls this (decided). When it's pinned, nothing auto-hides.
9. **Default page-turn keys: arrows + Space.** All of them are on by default. Later, Settings can change or disable each one (needs a key-bindings setting, Phase 2+). **Done (PR #14).**
10. **Readable highlights.** A highlight only tints the background behind the text. The text keeps its normal colour. Today the highlight makes the text harder to read; check contrast in light and dark. **Done (PR #16).**
11. **Bookmark marker on the page.** When the current page is bookmarked, show a bookmark icon in the page's top-right corner in a contrasting colour (e.g. red). Clicking it removes the bookmark. **Done (PR #18).**
    - It stays visible when the bars hide (decided). It looks like part of the page: drawn on the page's top-right corner, below the top bar, not inside it.
12. **Bottom bar** (hides together with the top bar, #8): **Done (PR #17).**
    - **page count** in the `8/500` format (#4),
    - a **slider** for scrubbing quickly through the book,
    - simple **‹ / ›** buttons at its left and right ends for previous/next page.

    These buttons live in the bottom bar, so they don't conflict with #1, which removes the large arrows beside the page.


## Batch 3 (owner, 2026-12-18) — done

13. **Taller reading area.** Use more of the screen height for the page. The text should run right up to the top and bottom bars, so the page visibly gets cut off where the bars are. **Done (PR #23).**
14. **Bigger bookmark marker.** Make the on-page bookmark marker (#11) 1.5× its current size. **Done (PR #24).**
15. **Page counting sometimes skips a page.** This is a bug. Open questions before debugging: **Done (PR #25 and PR #26).**
    - Where does it skip: in the bottom-bar count, the hidden-mode `8/500`, or both?
    - Does it happen in 1-page mode, 2-page mode, or both?
    - Is it on arrow, Space or Page keys, or after a slider or sidebar jump?
    - Does it happen at a particular place, such as a chapter start or a page with a heading or image?

    **Repro (owner, 2026-12-20):** book `beta-mates_121074368.epub` (owner's local copy, not in the repo). The count goes from 360 to 362; 361 never shows.
    - Page 360 ends with: "…I didn't rush it or do anything I knew drove him made, I just made love to him."
    - Page 362 starts with: "\"Emitt.\" I call sliding back in as he gasps a little…"
    - These two passages follow each other directly, so no text is skipped. Only the number jumps.
    - Owner answers: both `x/x` counters skip; 1-page mode; turned with arrows and Space; window 1260×766. It skips every time at this spot. A page number can also repeat (362 shows twice).
    - Code fact: the number is `pageOf` = `floor(firstVisibleChar / PAGE_SIZE) + 1`, where `PAGE_SIZE` is a fixed 1500 characters (`packages/shared`). A screen holds a varying number of characters, so a fixed-size count can skip or repeat. This is not yet confirmed for this spot: log `charOffset` on the 360 / 362 / 362 screens to check.
    - Owner note: one of the 362 screens has a large chapter title, so it holds less text. That fits the repeat.
    - **Decision (owner, 2026-12-20): bigger fixed blocks, sized to a real printed page.** A 200-page print book should show about 200 pages, not 500. Staying on the same number for a few turns is fine. Each place in the book keeps one number at any window size or font.
    - **Measured and decided (Task 3/4, 2026-12-20):** at PAGE_SIZE 1500 one screen held up to 3712 chars at 1260×766 (typically 3200–3700), 5452 at 1920×1080 with 1 page and 9721 with 2 pages. The owner chose a fixed `PAGE_SIZE = 2000`, like a printed page. On a small screen or with a big font the count may stay the same for several turns; that is intended. On a screen that holds more than 2000 chars (1260×766 and larger) the count can move by +2 per turn, but it never goes back. Fixture: 367 pages; saved books are upgraded by a Dexie migration (page map v2), with no re-import.
    - For the plan:
      - Pick the new `PAGE_SIZE` from print page sizes (a paperback page is roughly 1,800–2,400 characters). Check it against the fixture: Pride and Prejudice is about 300–400 pages in print and 489 at 1,500 today.
      - Measure how many characters a screen holds at 1260×766 and at a large window, to see whether skips remain.
      - Bump `PAGE_MAP_VERSION` so cached page maps rebuild.
      - Check the "bookmarked on this page" window in `bookmarks.ts` and the CLAUDE.md fixture numbers (489 pages, page 20).
16. **Clearer chapter groups in the Bookmarks tab.** Give the chapter header (for example "Chapter I.") a different colour, and add a small divider between groups. Together these make it obvious which bookmarks belong to one chapter. **Done (PR #27).**
17. **Copy and highlight as separate buttons.** Split the select-mode choice, today hidden in a dropdown list, into two buttons of their own in the top bar: one for copy and one for the marker (highlight). **Done (PR #28).**
18. **Slide animation for the bars and the sidebar.** The top and bottom bars slide in and out smoothly when they show or hide, instead of only fading. The sidebar gets the same treatment. Respect `prefers-reduced-motion`. **Done (PR #29).**


## Batch 4 (owner, 2026-12-21): mobile layout

Mobile = viewport below 768 px (the app's existing "narrow" breakpoint). Desktop and tablets (768 px and up) stay as they are.

19. **Mobile top bar.** Only three buttons: **Bookmark**, **Highlight**, **Copy**, and on the right side an **✕** that closes both bars. No back arrow, no book title, no page-layout choice (mobile is always one page), no text-size or Aa controls. **Done (`ui/18-mobile-bars`).**
20. **Mobile bottom bar.** Four icons in a row (reference: `img/mobile-bottom-bar-reference.png`; its headphones icon is not part of our version):
    - **☰ list icon:** opens a **full-page** contents view: the book (cover, title, author), the chapters, search, and the Chapters / Highlights / Bookmarks tab buttons at the bottom (today's sidebar, filling the screen).
    - **☀ themes icon:** opens a theme panel (like the progress panel): a **"Color"** title, then a **horizontal pill list of themes**. For now only **Light** and **Dark**.
    - **Progress icon** (a slider glyph, shown in the accent colour while its panel is open): opens the progress panel above the icon row. The panel has the count in a pill (`142 / 192`) and a wide slider whose thumb shows the percentage (`74%`). It has **no arrow buttons**: no ‹ ›, no « », no undo/redo.
    - **A icon:** opens the reading settings panel (like the progress panel): a **slider for text size**, and a **horizontal pill list of font names** (each pill a font, one selected).
    - The ‹ › prev/next buttons are dropped on mobile. The `x/x` count is **not** in the top or bottom bar on mobile; it shows only in the progress panel and in the hidden-bars corner (#23). No Library link on mobile. The theme pills always have one selected.
    - **The theme, progress and reading-settings panels open from the bottom bar** (owner, 2026-12-21): the bottom bar "expands" upward to show them, as one surface with the icon row. Nothing slides in from the side. (☰ is the exception: a full page.)
    - **Done** (bars and ☰ in `ui/18-mobile-bars`; the theme, progress and reading-settings panels in `ui/19-mobile-panels`).
21. **No Go back pill on mobile.** **Done (`ui/18-mobile-bars`).**
22. **Mobile taps and swipes.**
    - **Turning pages:** tap the **left** side of the page to go back, the **right** side to go forward, or **swipe**.
    - **Hiding both bars:** tap the **middle** of the page while the bars are shown, or tap the **✕** at the right of the top bar.
    - **Showing both bars:** tap the **middle** of the page, or tap the empty space at the **top** where the top bar usually is. The space at the bottom does **not** bring them back.
    - **Done (`ui/20-mobile-taps`).**
23. **Mobile, bars hidden: only three things on screen.** The chapter title in the **top-left** corner, in a smaller font. The book text. The page count `x/x` in the **bottom-right** corner, also smaller. Both keep today's grey (owner, 2026-12-21: no extra fading, it's grey already). **Done (`ui/18-mobile-bars`).**
