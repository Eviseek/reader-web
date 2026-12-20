import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePresence } from "./use-presence";

// No Testing Library here: a tiny component renders the hook and keeps its latest result.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
type Presence = { mounted: boolean; leaving: boolean };
let latest: Presence;
const report = (p: Presence) => (latest = p);
function Probe({ open, exitMs, onRender }: { open: boolean; exitMs: number; onRender(p: Presence): void }) {
  onRender(usePresence(open, exitMs));
  return null;
}
const render = (open: boolean, exitMs = 200) => act(() => root.render(createElement(Probe, { open, exitMs, onRender: report })));
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const reducedMotion = (matches: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: matches && query.includes("reduce"), media: query }));

beforeEach(() => {
  vi.useFakeTimers();
  reducedMotion(false);
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("usePresence", () => {
  it("is unmounted while closed and mounted while open", () => {
    render(false);
    expect(latest).toEqual({ mounted: false, leaving: false });
    render(true);
    expect(latest).toEqual({ mounted: true, leaving: false });
  });

  it("stays mounted and leaving for exitMs after closing, then unmounts", () => {
    render(true);
    render(false);
    expect(latest).toEqual({ mounted: true, leaving: true });
    advance(199);
    expect(latest).toEqual({ mounted: true, leaving: true });
    advance(1);
    expect(latest).toEqual({ mounted: false, leaving: false });
  });

  it("reopening while leaving cancels the exit: open, and still mounted after exitMs", () => {
    render(true);
    render(false);
    advance(50);
    render(true);
    expect(latest).toEqual({ mounted: true, leaving: false });
    expect(vi.getTimerCount()).toBe(0);
    advance(500);
    expect(latest).toEqual({ mounted: true, leaving: false });
  });

  it("closing again after a cancelled exit waits a full exitMs", () => {
    render(true);
    render(false);
    advance(150);
    render(true);
    render(false);
    advance(150); // a stale first timer would have unmounted it by now
    expect(latest).toEqual({ mounted: true, leaving: true });
    advance(50);
    expect(latest.mounted).toBe(false);
  });

  it("exitMs 0 unmounts at once", () => {
    render(true, 0);
    render(false, 0);
    expect(latest).toEqual({ mounted: false, leaving: false });
  });

  it("with prefers-reduced-motion: reduce, it unmounts at once", () => {
    reducedMotion(true);
    render(true);
    render(false);
    expect(latest).toEqual({ mounted: false, leaving: false });
  });

  it("unmounting while leaving clears the timer", () => {
    render(true);
    render(false);
    expect(vi.getTimerCount()).toBe(1);
    act(() => root.unmount());
    expect(vi.getTimerCount()).toBe(0);
    root = createRoot(document.createElement("div")); // a fresh root for afterEach to unmount
  });
});
