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

