import { expect, type Page } from "@playwright/test";

// Helpers for specs that select text inside the book iframe (shared by highlights and walkthrough).

/**
 * Selects `phrase` (whitespace-insensitive) in the shown section of the book iframe: its first
 * occurrence inside the first match of `context` (default: the phrase itself), then dispatches the events foliate-reader listens for (selectionchange, pointerup).
 * `phrase` = null selects the first whitespace-only text node instead.
 */
export async function select(page: Page, phrase: string | null, context = phrase, pointerups = 1) {
  const found = await page.evaluate(
    async ([phrase, context, pointerups]) => {
      const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
      const doc = view?.renderer?.getContents()[0]?.doc;
      if (!doc) return false;
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      const nodes: Text[] = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
      const range = doc.createRange();
      if (phrase === null) {
        const ws = nodes.find((t) => t.data.length > 0 && !t.data.trim());
        if (!ws) return false;
        range.selectNodeContents(ws);
      } else {
        // Concatenate the text nodes and match with flexible whitespace, then map back to nodes.
        const starts: number[] = [];
        let all = "";
        for (const t of nodes) {
          starts.push(all.length);
          all += t.data;
        }
        const pattern = (t: string) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"));
        const outer = pattern(context ?? phrase).exec(all);
        const inner = outer && pattern(phrase).exec(outer[0]);
        if (!outer || !inner) return false;
        const m = { index: outer.index + inner.index, 0: inner[0] };
        const at = (pos: number, end: boolean): [Node, number] => {
          let i = nodes.length - 1;
          while (i > 0 && (end ? starts[i] >= pos : starts[i] > pos)) i--;
          return [nodes[i], pos - starts[i]];
        };
        range.setStart(...at(m.index, false));
        range.setEnd(...at(m.index + m[0].length, true));
      }
      const sel = doc.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
      doc.dispatchEvent(new Event("selectionchange"));
      for (let i = 0; i < pointerups; i++) doc.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
      // The reader reads the selection on a setTimeout(0) after pointerup; timers run in order,
      // so once ours fires, it has seen this selection (and the next select() can't race it).
      await new Promise((r) => setTimeout(r, 0));
      return true;
    },
    [phrase, context, pointerups] as const,
  );
  expect(found, `phrase ${JSON.stringify(phrase)} not found in the shown section`).toBe(true);
}

/** Is there a text selection left in the book iframe? */
export const hasSelection = (page: Page) =>
  page.evaluate(() => {
    const view = document.querySelector("foliate-view") as (Element & { renderer?: { getContents(): { doc: Document }[] } }) | null;
    const sel = view?.renderer?.getContents()[0]?.doc.getSelection();
    return !!sel && !sel.isCollapsed;
  });
