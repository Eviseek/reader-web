/**
 * The dev/test-only reader hook, `window.__readerTest`. FoliateReader installs it when
 * NODE_ENV !== "production"; e2e specs use it through e2e/reader-hook.ts.
 *
 * This is the ONE declaration of the global: specs must not declare `__readerTest`
 * themselves (two declarations of a global with different types don't compile).
 * Add new members here.
 */

/** One drawn highlight: its text, the SVG rects drawn, the range's current rects, on screen? */
export type HighlightOverlayEntry = { text: string; drawn: number[][]; live: number[][]; visible: boolean };

export type ReaderTestHook = {
  goTo(target: { charOffset: number } | { cfi: string }): Promise<void>;
  /** How many times Reader.search() has been called (debounce check). */
  searchCalls(): number;
  /** The last relocate event: where the visible text starts and ends (null before the first). */
  relocate(): { charOffset: number; endCharOffset: number } | null;
  /** The highlights drawn in the loaded section (Review Focus 2). */
  highlightOverlay(): HighlightOverlayEntry[];
};

declare global {
  interface Window {
    __readerTest?: ReaderTestHook;
  }
}
