/**
 * The single definition of a section's "visible text", shared by the page map
 * (import time), highlights, selections and progress (render time).
 *
 * - Text nodes under `body`, excluding anything inside `script` and `style`.
 * - Whitespace (CSS whitespace: space, tab, LF, CR, FF) runs collapse to one
 *   space, also across node boundaries.
 * - Block-level element boundaries and `<br>` count as whitespace, so
 *   `<p>a</p><p>b</p>` reads "a b" (otherwise words of adjacent paragraphs
 *   would glue together).
 * - Leading and trailing whitespace is dropped.
 *
 * It uses tag names only (never computed styles), so it gives the same answer
 * for an unrendered DOMParser document and for the rendered iframe document.
 * Results are cached per Document; section documents are treated as immutable.
 */

const SKIP = new Set(["script", "style", "template", "noscript"]);
const BLOCK = new Set([
  "address", "article", "aside", "blockquote", "body", "br", "caption", "dd", "details",
  "div", "dl", "dt", "figcaption", "figure", "footer", "h1", "h2", "h3", "h4", "h5", "h6",
  "header", "hr", "li", "main", "nav", "ol", "p", "pre", "section", "summary", "table",
  "tbody", "td", "tfoot", "th", "thead", "tr", "ul",
]);
const isWs = (c: number) => c === 32 || c === 9 || c === 10 || c === 13 || c === 12;

type TextRecord = { node: Text; outStart: number; pendingAtStart: boolean };

type TextIndex = {
  text: string;
  records: TextRecord[];
  recordOf: Map<Node, number>;
  /** For each normalized char: record index of the raw char that produced it (-1 for a virtual space). */
  charRec: Int32Array;
  /** For each normalized char: offset of that raw char inside its text node. */
  charOff: Int32Array;
};

const cache = new WeakMap<Document, TextIndex>();

function bodyOf(doc: Document): Node {
  return doc.body ?? doc.getElementsByTagName("body")[0] ?? doc.documentElement;
}

function buildIndex(doc: Document): TextIndex {
  const out: string[] = [];
  const charRec: number[] = [];
  const charOff: number[] = [];
  const records: TextRecord[] = [];
  const recordOf = new Map<Node, number>();
  let pending = false;
  // Where the pending space came from (first raw whitespace char of the run).
  let spaceRec = -1;
  let spaceOff = 0;

  const boundary = () => {
    if (out.length > 0 && !pending) {
      pending = true;
      spaceRec = -1;
    }
  };

  const visitText = (node: Text) => {
    const r = records.length;
    records.push({ node, outStart: out.length, pendingAtStart: pending });
    recordOf.set(node, r);
    const s = node.data;
    for (let k = 0; k < s.length; k++) {
      if (isWs(s.charCodeAt(k))) {
        if (out.length > 0 && !pending) {
          pending = true;
          spaceRec = r;
          spaceOff = k;
        }
        continue;
      }
      if (pending) {
        out.push(" ");
        charRec.push(spaceRec);
        charOff.push(spaceOff);
        pending = false;
      }
      out.push(s[k]);
      charRec.push(r);
      charOff.push(k);
    }
  };

  const visit = (node: Node) => {
    if (node.nodeType === 3 || node.nodeType === 4) {
      visitText(node as Text);
      return;
    }
    if (node.nodeType !== 1) return;
    const name = (node as Element).localName.toLowerCase();
    if (SKIP.has(name)) return;
    const block = BLOCK.has(name);
    if (block) boundary();
    for (let c = node.firstChild; c; c = c.nextSibling) visit(c);
    if (block) boundary();
  };

  visit(bodyOf(doc));
  return {
    text: out.join(""),
    records,
    recordOf,
    charRec: Int32Array.from(charRec),
    charOff: Int32Array.from(charOff),
  };
}

function indexOf(doc: Document): TextIndex {
  let idx = cache.get(doc);
  if (!idx) {
    idx = buildIndex(doc);
    cache.set(doc, idx);
  }
  return idx;
}

export function normalizedText(doc: Document): string {
  return indexOf(doc).text;
}

/**
 * Local offset (in normalizedText) of a DOM boundary point. A point inside a
 * collapsed whitespace run maps to the char after the space, so the point
 * before a word always maps to that word's first char.
 */
export function offsetOfPoint(doc: Document, node: Node, offset: number): number {
  const idx = indexOf(doc);
  const len = idx.text.length;
  const r = idx.recordOf.get(node);
  if (r !== undefined) {
    const { outStart, pendingAtStart } = idx.records[r];
    let out = outStart;
    let pending = pendingAtStart;
    const s = (node as Text).data;
    const end = Math.min(offset, s.length);
    for (let k = 0; k < end; k++) {
      if (isWs(s.charCodeAt(k))) {
        if (out > 0) pending = true;
      } else {
        out += pending ? 2 : 1;
        pending = false;
      }
    }
    return Math.min(pending ? out + 1 : out, len);
  }
  // Element (or unindexed) container: use the first indexed text node at or after the point.
  const point = doc.createRange();
  try {
    point.setStart(node, offset);
  } catch {
    return 0;
  }
  let lo = 0;
  let hi = idx.records.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (point.comparePoint(idx.records[mid].node, 0) >= 0) hi = mid;
    else lo = mid + 1;
  }
  if (lo >= idx.records.length) return len;
  return offsetOfPoint(doc, idx.records[lo].node, 0);
}

/** A DOM Range covering normalizedText[start, end). Offsets are clamped. */
export function rangeFromOffsets(doc: Document, start: number, end: number): Range {
  const idx = indexOf(doc);
  const len = idx.text.length;
  const s = Math.min(Math.max(start, 0), len);
  const e = Math.min(Math.max(end, s), len);
  const range = doc.createRange();

  const pointBefore = (i: number): [Node, number] => {
    if (i >= len) {
      // No visible text at all (e.g. only whitespace nodes, like a cover page): end of body.
      if (len === 0 || idx.records.length === 0) {
        const body = bodyOf(doc);
        return [body, body.childNodes.length];
      }
      // After the last visible char (trailing whitespace is not part of the text).
      return pointAfter(len - 1);
    }
    const r = idx.charRec[i];
    if (r === -1) return pointBefore(i + 1); // virtual space (block boundary)
    return [idx.records[r].node, idx.charOff[i]];
  };
  const pointAfter = (i: number): [Node, number] => {
    const r = idx.charRec[i];
    if (r === -1) return pointBefore(i + 1);
    return [idx.records[r].node, idx.charOff[i] + 1];
  };

  const [sn, so] = pointBefore(s);
  range.setStart(sn, so);
  if (e > s) {
    const [en, eo] = pointAfter(e - 1);
    range.setEnd(en, eo);
  } else {
    range.collapse(true);
  }
  return range;
}

/** Local offset of the element with this id (or `name`, for old-style anchors), or undefined. */
export function offsetOfElement(doc: Document, id: string): number | undefined {
  const el =
    doc.getElementById(id) ??
    Array.from(doc.getElementsByTagName("*")).find((e) => e.getAttribute("name") === id);
  if (!el?.parentNode) return undefined;
  const parent = el.parentNode;
  const i = Array.prototype.indexOf.call(parent.childNodes, el) as number;
  return offsetOfPoint(doc, parent, i);
}

const isSpaceChar = (c: string | undefined) => c !== undefined && /\s/.test(c);

/**
 * A selection's local span in `text` (normalizedText of its section), clamped to the
 * section's `limit` (its page-map charCount) and trimmed of edge whitespace.
 * Null when nothing visible is left (an empty or whitespace-only selection).
 */
export function trimSpan(text: string, start: number, end: number, limit: number): { start: number; end: number } | null {
  let e = Math.min(end, limit);
  let s = Math.min(start, e);
  while (s < e && isSpaceChar(text[s])) s++;
  while (e > s && isSpaceChar(text[e - 1])) e--;
  return s < e ? { start: s, end: e } : null;
}
