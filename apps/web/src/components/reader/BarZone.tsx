"use client";

import type { ReactNode } from "react";
import { useEngagement } from "./use-auto-hide";

const FADE = "transition-opacity duration-200 motion-reduce:transition-none";

/**
 * The always-present strip a bar lives in (#8). It keeps its height when the bar is hidden, so
 * the book area never resizes (a resize re-paginates), and it always takes pointer events: it is
 * the "move the mouse here" target that brings the bars back. While hidden it shows `ambient`
 * (the chapter, or the page count) in place of the bar.
 *
 * z-35 lifts it above the overlay sidebar's backdrop (z-30, below the sidebar's z-40): otherwise
 * the backdrop would take the pointer over a visible bar, and the bars would hide under it.
 */
export function BarZone({
  edge,
  visible,
  onActivity,
  onHold,
  ambient,
  children,
}: {
  edge: "top" | "bottom";
  visible: boolean;
  onActivity(): void;
  onHold(on: boolean): void;
  ambient: ReactNode;
  children: ReactNode;
}) {
  const engagement = useEngagement(onHold);
  return (
    <div
      data-testid={`bar-zone-${edge}`}
      className="relative z-35 h-12 shrink-0 bg-reading"
      onPointerEnter={() => {
        engagement.onPointerEnter();
        onActivity();
      }}
      onPointerLeave={engagement.onPointerLeave}
      onPointerMove={onActivity}
      onPointerDown={onActivity}
      onFocus={engagement.onFocus}
      onBlur={engagement.onBlur}
    >
      {/* A duplicate of what the bar shows, for sighted users only while the bar is hidden. */}
      <div aria-hidden className={`absolute inset-0 ${FADE} ${visible ? "opacity-0" : "opacity-100"}`}>
        {ambient}
      </div>
      <div className={`absolute inset-0 ${FADE} ${visible ? "opacity-100" : "pointer-events-none opacity-0"}`}>{children}</div>
    </div>
  );
}
