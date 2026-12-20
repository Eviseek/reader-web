import type { HighlightOverlayEntry, ReaderTestHook } from "../test-hook";

/** What the hook needs from FoliateReader (kept as a small interface so the reader's privates stay private). */
export type TestHookHost = {
  goTo: ReaderTestHook["goTo"];
  searchCalls(): number;
  relocate: ReaderTestHook["relocate"];
  viewRect(): DOMRect | undefined;
  /** The drawn highlights of the loaded section: range + the SVG element drawn for it. */
  drawn(): Iterable<{ range: Range; element: SVGElement }>;
};

/**
 * Installs `window.__readerTest` and returns a function that removes it again.
 * Lives in its own module so a production build can drop it: FoliateReader calls it only behind
 * `process.env.NODE_ENV !== "production"`, which the bundler replaces with a constant.
 */
export function installTestHook(host: TestHookHost): () => void {
  const hook: ReaderTestHook = {
    goTo: (target) => host.goTo(target),
    searchCalls: () => host.searchCalls(),
    relocate: () => host.relocate(),
    highlightOverlay: (): HighlightOverlayEntry[] => {
      const viewBox = host.viewRect();
      return [...host.drawn()].map(({ range, element }) => {
        const live = Array.from(range.getClientRects()).map((r) => [r.left, r.top, r.width, r.height]);
        const drawn = Array.from(element.querySelectorAll("rect")).map((r) =>
          ["x", "y", "width", "height"].map((a) => Number(r.getAttribute(a))),
        );
        // Client rects are in the iframe's coordinates; shift them into the page's.
        const frame = range.startContainer.ownerDocument?.defaultView?.frameElement?.getBoundingClientRect();
        const visible =
          !!viewBox &&
          !!frame &&
          live.some(([x, y, w, h]) => {
            const cx = frame.left + x + w / 2;
            const cy = frame.top + y + h / 2;
            return cx >= viewBox.left && cx <= viewBox.right && cy >= viewBox.top && cy <= viewBox.bottom;
          });
        return { text: range.toString(), drawn, live, visible };
      });
    },
  };
  window.__readerTest = hook;
  return () => {
    if (window.__readerTest === hook) delete window.__readerTest;
  };
}
