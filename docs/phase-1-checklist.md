# Phase 1 spec checklist

Spec: `docs/superpowers/specs/2026-12-17-reader-web-design.md` §3 and §3.1. Tasks 1-12 = PRs #1-#12 (stacked); Task 13 will be PR #13. A ticked box means the item is built and was checked, by an e2e or unit test or by hand while reviewing. It does not mean every item has its own test (see the gaps below). The final walkthrough (`apps/web/e2e/walkthrough.spec.ts`, #13) re-checks the main path in one session.

## §3 Phase 1
- [x] Add books: file picker and drag and drop, stored in IndexedDB. Tasks 4, 5, 6 (#4, #5, #6)
- [x] Library grid: cover, title, author, progress %, open, delete; same file twice is not duplicated (SHA-256). #6
- [x] Bad files (not an EPUB, corrupt zip, over 100 MB, DRM) give an error toast and leave the library unchanged. #6
- [x] Paginated reading, no long scroll. #7
- [x] ~~Arrows on screen~~ and keyboard (left/right, PageUp/PageDown). #7. On-screen arrows removed and keys extended (arrows, Space): see `docs/feedback/ui-feedback.md` (#1, #2, #9, #12).
- [x] 1 / 2 pages toggle; two pages only when the reading area is 900 px or wider. #7
- [x] Text size A- / % / A+ (70-200%), text reflows. #7
- [x] Sidebar open by default and hideable; top row with toggle, search, pin; no menu icon. #9
- [x] Pin: pinned sits beside the page, unpinned slides over and closes after a jump; state remembered. #9
- [x] Search field, options (Match case, Whole words), results grouped under collapsible headings with counts, snippets with bold red match, click jumps and flashes the match, 300 ms debounce, streaming, clear returns to chapters. #12
- [x] Book header with cover, title, author, and an info dialog (publisher, language, date, description, date added, file size). #9
- [x] Chapter list with virtual page numbers, "Current position" row, wrapping titles, click to jump, auto-scroll. #9
- [x] Bottom tab bar: chapters, highlights, bookmarks. #9 (tabs), #10 (highlights list), #11 (bookmarks list)
- [x] Select-mode menu (Instant Copy / Instant Highlight), remembered, default Highlight. #10
- [x] Copy mode: copies, "Copied" toast, no highlight; denied clipboard shows "Couldn't copy". #10
- [x] Bookmark button toggles the current page, outline vs filled. #11
- [x] Themes Light / Dark / System for app and book; highlight color tuned per theme. #8, #10
- [x] Five fonts (Publisher default, Literata, Georgia, Inter, Atkinson Hyperlegible), self-hosted, plus Latin Extended for Czech. #8
- [x] Toolbar layout (menu, Library, title, bookmark, select mode, page toggle, size, Aa). #7, #8, #10, #11
- [x] ~~Footer "p. X of N . Chapter".~~ #7. Now the bottom bar with `8/500`, chapter and a slider: see `docs/feedback/ui-feedback.md` (#4, #12).
- [x] Virtual pages of 1,500 characters, independent of font, size and window. #2, #5
- [x] Resumes where you left off. #7
- [x] Page mode, size, font, theme, sidebar state remembered per device. #7, #8, #9
- [x] Narrow screens (below 768 px): one page, sidebar is a slide-over. #7, #9
- [x] Warm paper look, serif reading font. #8

## §3.1 Highlight overlap rules
- [x] Plain text only: new highlight. #3, #10
- [x] Entirely inside a highlight: only that part is removed, the middle splits into two. #3, #10
- [x] Partly on a highlight: merged into one. #3, #10
- [x] Spanning two highlights: merged into one. #3, #10
- [x] Records stay sync-friendly (split = 1 updated + 1 new; merge = 1 updated + others soft-deleted). #3, #10
- [x] Highlights stay on the same words after text size, font, 1/2 pages and reload. #10

## Partly done or deferred (honest list)
- **Page number after a jump in two-page mode:** the footer and "Current position" follow the first visible character, so right after a chapter jump they can show the previous chapter. Chosen on purpose (like Kindle), but it can surprise. (#9)
- **Position can drift:** after a layout change (1/2 pages, text size) the position can land slightly earlier; the cause is not established. (#7, #10)
- **Copy mode copies whitespace-collapsed text**, so line breaks and paragraph gaps are lost. (#10)
- **Search on very common words** (for example "the", about 8,500 matches) renders every card at once and is slow. No virtualization. (#12)
- **Settings are not synced between tabs**, and the theme is stored twice, so two open tabs can drift until a reload. (#8)
- **Unpinned sidebar:** a jump stores `sidebarOpen: false`. The slide-over has no focus trap, and the tabs lack arrow-key navigation. Accessibility gaps. (#9)
- **Escape closes dialogs only outside the book**, not when focus is inside the book iframe. (#9)
- **Soft-deleted rows** and storage-blocked cases are handled, but some edge paths (multi-delete partial failure, concurrent open) are untested. (#6, #11)
- **A new book section can flash white briefly** before the theme styles apply (foliate-level). (#8)
- **Console noise in production** (React's inline timing script blocked by CSP). (#7)
- **Bookmark "current page" is a 1,500-char window**, not the visible screen, so in 2-page mode a bookmarked spread can show an outline icon. (#11)
- **Opening a book rewrites the progress `updatedAt`.** Must be fixed before Phase 2 sync. (#7)
- **PageUp/PageDown has no test**; only the arrow keys are covered. (#7)
- **No visual test for drag and drop** beyond the file picker path; a resize with highlights on screen is untested. (#6, #10)

## Spec-wording deviations (by ruling)
- Below 768 px the sidebar starts closed and its state is not persisted (spec: "open by default, state remembered"). (#9)
- "Current position" in the chapter list auto-scrolls only when the chapter changes and the row is off-screen, not on every move. (#9)

Not built on purpose (per the spec): drawing tool, a menu in the sidebar, a selection popover, notes on highlights, multiple highlight colors.
