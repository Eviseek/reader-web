import { describe, expect, it } from "vitest";
import { normalizedText, offsetOfElement, offsetOfPoint, rangeFromOffsets, trimSpan } from "./text-offsets";

const html = (body: string) =>
  new DOMParser().parseFromString(`<!DOCTYPE html><html><head><title>t</title></head><body>${body}</body></html>`, "text/html");

const xhtml = (body: string) =>
  new DOMParser().parseFromString(
    `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>${body}</body></html>`,
    "application/xhtml+xml",
  );

describe("text offsets (brief example)", () => {
  const doc = html("<p>Hello   <b>brave</b>\n new</p><p>world</p><script>x</script>");
  const bTextNode = doc.querySelector("b")!.firstChild!;

  it("normalizes visible text", () => {
    expect(normalizedText(doc)).toBe("Hello brave new world");
  });

  it("maps a point to a local offset", () => {
    expect(offsetOfPoint(doc, bTextNode, 0)).toBe(6);
  });

  it("builds a range from offsets and round-trips its end", () => {
    const r = rangeFromOffsets(doc, 6, 11);
    expect(r.toString()).toBe("brave");
    expect(offsetOfPoint(doc, r.endContainer, r.endOffset)).toBe(11);
  });

  it("returns undefined for a missing element id", () => {
    expect(offsetOfElement(doc, "missing")).toBeUndefined();
  });
});

describe("text offsets (edge cases)", () => {
  it("drops leading and trailing whitespace and skips style", () => {
    const doc = html("  \n <div> <style>p{}</style> a </div>\n ");
    expect(normalizedText(doc)).toBe("a");
  });

  it("treats <br> as whitespace", () => {
    expect(normalizedText(html("<p>one<br/>two</p>"))).toBe("one two");
  });

  it("does not split inline elements", () => {
    expect(normalizedText(html("<p>un<i>believ</i>able</p>"))).toBe("unbelievable");
  });

  it("finds element offsets, including name= anchors", () => {
    const doc = html('<h1>Title</h1><h2 id="c2">Chapter 2</h2><p><a name="n1"></a>Body</p>');
    const text = normalizedText(doc);
    expect(offsetOfElement(doc, "c2")).toBe(text.indexOf("Chapter 2"));
    expect(offsetOfElement(doc, "n1")).toBe(text.indexOf("Body"));
  });

  it("maps element-container points to the next text", () => {
    const doc = html("<p>ab</p><p>cd</p>");
    const second = doc.querySelectorAll("p")[1];
    expect(offsetOfPoint(doc, second, 0)).toBe(3);
    expect(offsetOfPoint(doc, doc.body, doc.body.childNodes.length)).toBe(5);
  });

  it("round-trips every word of a range", () => {
    const doc = html("<p>It is a  truth</p>\n<p> universally <em>acknowledged</em>, that</p>");
    const text = normalizedText(doc);
    expect(text).toBe("It is a truth universally acknowledged, that");
    for (const word of ["It", "truth", "universally", "acknowledged", "that"]) {
      const start = text.indexOf(word);
      const r = rangeFromOffsets(doc, start, start + word.length);
      expect(r.toString()).toBe(word);
      expect(offsetOfPoint(doc, r.startContainer, r.startOffset)).toBe(start);
      expect(offsetOfPoint(doc, r.endContainer, r.endOffset)).toBe(start + word.length);
    }
  });

  it("clamps out-of-range offsets", () => {
    const doc = html("<p>abc</p>");
    expect(rangeFromOffsets(doc, 10, 20).toString()).toBe("");
    expect(rangeFromOffsets(doc, 0, 99).toString()).toBe("abc");
  });

  it("returns a collapsed range for a page with only whitespace text (e.g. a cover)", () => {
    const doc = html('<div>\n  <img src="c.png"/>\n</div>');
    expect(normalizedText(doc)).toBe("");
    const r = rangeFromOffsets(doc, 0, 1);
    expect(r.collapsed).toBe(true);
    expect(r.startContainer).toBe(doc.body);
  });

  it("works on XHTML documents", () => {
    const doc = xhtml('<p id="x">Hello <b>world</b></p>');
    expect(normalizedText(doc)).toBe("Hello world");
    expect(offsetOfElement(doc, "x")).toBe(0);
    expect(rangeFromOffsets(doc, 6, 11).toString()).toBe("world");
  });
});

describe("trimSpan (selection trim and clamp)", () => {
  const text = "It is a truth universally acknowledged";

  it("keeps a span that has no edge whitespace", () => {
    expect(trimSpan(text, 8, 13, text.length)).toEqual({ start: 8, end: 13 });
  });

  it("drops leading and trailing whitespace", () => {
    // " truth " → "truth"
    expect(trimSpan(text, 7, 14, text.length)).toEqual({ start: 8, end: 13 });
  });

  it("returns null for a whitespace-only span", () => {
    expect(trimSpan(text, 7, 8, text.length)).toBeNull();
    expect(trimSpan("a   \u00a0 b", 1, 6, 9)).toBeNull();
  });

  it("returns null for an empty span", () => {
    expect(trimSpan(text, 5, 5, text.length)).toBeNull();
  });

  it("clamps the end to the section length", () => {
    // The selection's end point is past this section's text (e.g. it ran into the next one).
    expect(trimSpan("abc def", 4, 99, 7)).toEqual({ start: 4, end: 7 });
  });

  it("clamps the start to the clamped end, so a span past the section is empty", () => {
    expect(trimSpan("abc", 10, 20, 3)).toBeNull();
  });

  it("clamps to the limit before trimming", () => {
    // The limit cuts the span at "a" + space; the trailing space is then trimmed.
    expect(trimSpan("ab cd", 0, 5, 3)).toEqual({ start: 0, end: 2 });
  });
});
