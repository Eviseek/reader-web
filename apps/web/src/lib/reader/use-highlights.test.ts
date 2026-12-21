import { describe, expect, it } from "vitest";
import type { Highlight, Span } from "@reader/shared";
import type { SelectionEvent } from "./reader";
import { planHighlightChanges } from "./use-highlights";

// Absolute offsets into this text stand in for a section's normalized text.
const BOOK = "It is a truth universally acknowledged, that a single man";
const at = (s: string): Span => ({ start: BOOK.indexOf(s), end: BOOK.indexOf(s) + s.length });
const loc = (span: Span) => ({ href: "ch1", cfi: `cfi-${span.start}-${span.end}` });
const NOW = "2026-12-17T10:00:00.000Z";
const OLD = "2026-12-01T10:00:00.000Z";

const highlight = (id: string, s: string): Highlight => ({
  id,
  bookId: "b",
  span: at(s),
  text: s,
  locator: loc(at(s)),
  createdAt: OLD,
  updatedAt: OLD,
});
const selection = (s: string): SelectionEvent => ({ span: at(s), text: s, locator: loc(at(s)) });
/** describeSpan with the section loaded. */
const loaded = (span: Span) => ({ text: BOOK.slice(span.start, span.end), locator: loc(span) });
/** describeSpan with the section not loaded. */
const notLoaded = () => null;
let n = 0;
const newId = () => `new-${++n}`;

describe("planHighlightChanges", () => {
  it("creates a highlight with an id, timestamps, text and locator", () => {
    const plan = planHighlightChanges([], selection("truth"), "b", loaded, NOW, newId);
    expect(plan.upserts).toEqual([
      { id: expect.any(String), bookId: "b", span: at("truth"), text: "truth", locator: loc(at("truth")), createdAt: NOW, updatedAt: NOW },
    ]);
    expect(plan.removeIds).toEqual([]);
    expect(plan.next).toEqual(plan.upserts);
  });

  it("splits: updates the left part (keeping createdAt), creates the right part, trims the spaces left over", () => {
    const h = highlight("h1", "truth universally acknowledged");
    const plan = planHighlightChanges([h], selection("universally"), "b", loaded, NOW, newId);
    expect(plan.upserts.map((u) => [u.id === "h1", u.text, u.createdAt, u.updatedAt])).toEqual([
      [true, "truth", OLD, NOW],
      [false, "acknowledged", NOW, NOW],
    ]);
    expect(plan.upserts[1].locator).toEqual(loc(at("acknowledged")));
    expect(plan.next.map((x) => x.text)).toEqual(["truth", "acknowledged"]);
  });

  it("merges: one updated, the others removed", () => {
    const a = highlight("a", "truth");
    const b = highlight("b2", "acknowledged");
    const plan = planHighlightChanges([a, b], selection("truth universally acknowledged"), "b", loaded, NOW, newId);
    expect(plan.upserts.map((u) => [u.id, u.text])).toEqual([["a", "truth universally acknowledged"]]);
    expect(plan.removeIds).toEqual(["b2"]);
    expect(plan.next.map((x) => x.id)).toEqual(["a"]);
  });

  it("without a loaded section, a merge rebuilds its text from the selection and old highlights", () => {
    const a = highlight("a", "truth");
    const b = highlight("b2", "acknowledged");
    const plan = planHighlightChanges([a, b], selection("truth universally acknowledged"), "b", notLoaded, NOW, newId);
    expect(plan.upserts[0].text).toBe("truth universally acknowledged");
    // A piece that starts where the span starts (here the selection) gives the locator.
    expect(plan.upserts[0].locator).toEqual(loc(at("truth universally acknowledged")));
  });

  it("without a loaded section, a split keeps the right text for both parts", () => {
    const h = highlight("h1", "truth universally acknowledged");
    const plan = planHighlightChanges([h], selection("universally"), "b", notLoaded, NOW, newId);
    expect(plan.upserts.map((u) => u.text)).toEqual(["truth", "acknowledged"]);
  });

  it("removes a highlight the selection covers exactly", () => {
    const h = highlight("h1", "truth");
    const plan = planHighlightChanges([h], selection("truth"), "b", loaded, NOW, newId);
    expect(plan.upserts).toEqual([]);
    expect(plan.removeIds).toEqual(["h1"]);
    expect(plan.next).toEqual([]);
  });
});
