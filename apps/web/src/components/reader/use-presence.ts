"use client";

import { useEffect, useState } from "react";

/**
 * Keeps something mounted while it animates out (#18). While `open` it is mounted; when `open`
 * turns false it stays mounted for `exitMs` with `leaving: true` (style it as gone, make it
 * inert), then unmounts. Reopening while it is leaving cancels the exit, so it never flickers or
 * remounts. With `prefers-reduced-motion: reduce` there is no exit: it unmounts at once.
 *
 * A timer, not `transitionend`: that event never fires when nothing transitions (reduced motion,
 * a hidden tab, or a style that was already at its end value), and the element would never leave.
 */
export function usePresence(open: boolean, exitMs: number): { mounted: boolean; leaving: boolean } {
  const [leaving, setLeaving] = useState(false);
  // Adjusted during render ("storing information from previous renders" in the React docs), not
  // in an effect: the render that closes it is already the leaving one, with no frame in between
  // where it is unmounted (a flicker) or shown as open.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    setLeaving(!open && exitMs > 0 && !prefersReducedMotion());
  }

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(false), exitMs);
    return () => clearTimeout(timer); // reopened, or unmounted, before the exit ended
  }, [leaving, exitMs]);

  return { mounted: open || leaving, leaving: !open && leaving };
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
