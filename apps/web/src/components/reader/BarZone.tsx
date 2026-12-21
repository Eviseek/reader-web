"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { BACKDROP_TINT, FADE, SLIDE } from "./chrome-styles";
import { useEngagement } from "./use-auto-hide";

/** How long after a revealing tap lifts its click may still arrive. */
const TAP_CLICK_MS = 500;

/**
 * The always-present strip a bar lives in (#8). It keeps its height when the bar is hidden, so
 * the book area never resizes (a resize re-paginates), and it always takes pointer events: it is
 * the "move the mouse here" target that brings the bars back. While hidden it shows `ambient`
 * (the chapter, or the page count) in place of the bar.
 *
 * z-35 lifts it above the overlay sidebar's backdrop (z-30, below the sidebar's z-40): otherwise
 * the backdrop would take the pointer over a visible bar, and the bars would hide under it. While
 * that backdrop is up (`dimmed`), the zone draws the same tint over itself, so the whole view dims
 * evenly; the tint takes no pointer events.
 *
 * The bar slides out of the zone as it fades (#18): up for the top bar, down for the bottom one.
 * `overflow-hidden` clips it to the zone, so a sliding bar never draws over the page text, which
 * runs right up to the zone's edge. (Menus and tooltips are portaled, so the clip doesn't cut them.)
 *
 * `data-autohide` marks it for ReaderView, which moves stray mouse focus out when the bars hide.
 *
 * `revealOnTap={false}` (the phone's bottom zone, #22): while the bar is hidden, a touch or pen
 * press on the zone is ignored, so it doesn't bring the bars back. The mouse still reveals them.
 */
export function BarZone({
  edge,
  visible,
  dimmed,
  tintShown,
  onActivity,
  onHold,
  ambient,
  revealOnTap = true,
  children,
}: {
  edge: "top" | "bottom";
  visible: boolean;
  /** The overlay sidebar's backdrop is up: tint the zone like the page under the backdrop. */
  dimmed: boolean;
  /** The tint's target: faded in while the backdrop is shown, faded out as it leaves. */
  tintShown: boolean;
  onActivity(): void;
  onHold(on: boolean): void;
  ambient: ReactNode;
  /** Whether a touch or pen press on the hidden bar's zone shows it (default true). */
  revealOnTap?: boolean;
  children: ReactNode;
}) {
  const engagement = useEngagement(onHold);
  const swallowTapClick = useTapRevealGuard();
  // A finger on the hidden zone must not reveal it, by activity or by a hold (a hold shows the
  // chrome too). Once the bar is shown, the zone works as usual.
  const ignored = (e: PointerEvent) => !revealOnTap && !visible && e.pointerType !== "mouse";
  return (
    <div
      data-testid={`bar-zone-${edge}`}
      data-autohide=""
      className="relative z-35 h-12 shrink-0 overflow-hidden bg-reading"
      onPointerEnter={(e) => {
        if (ignored(e)) return;
        swallowTapClick(e, visible);
        engagement.onPointerEnter();
        onActivity();
      }}
      onPointerLeave={engagement.onPointerLeave}
      onPointerMove={(e) => {
        if (!ignored(e)) onActivity();
      }}
      onPointerDown={(e) => {
        if (ignored(e)) return;
        swallowTapClick(e, visible);
        onActivity();
      }}
      onFocus={engagement.onFocus}
      onBlur={engagement.onBlur}
    >
      {/* A duplicate of what the bar shows, for sighted users only while the bar is hidden. */}
      <div aria-hidden className={`absolute inset-0 ${FADE} ${visible ? "opacity-0" : "opacity-100"}`}>
        {ambient}
      </div>
      <div
        data-testid={`bar-layer-${edge}`}
        className={`absolute inset-0 ${SLIDE} ${visible ? "opacity-100" : `pointer-events-none opacity-0 ${edge === "top" ? "-translate-y-full" : "translate-y-full"}`}`}
      >
        {children}
      </div>
      {/* Mounted with the backdrop and faded with it, so the two always match. */}
      {dimmed && (
        <div
          aria-hidden
          data-testid="bar-zone-tint"
          className={`pointer-events-none absolute inset-0 ${BACKDROP_TINT} ${FADE} ${tintShown ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </div>
  );
}

/**
 * A tap on a hidden bar must only reveal it. Touch fires pointerenter and pointerdown at
 * touchstart; they reveal the bars (and an overlay sidebar) at once, so by the time the finger
 * lifts, the tap's click would land on whatever control is now under it: "Next page", the
 * Library link, the sidebar's "Hide sidebar". So a touch or pen press that starts while the bar
 * is hidden swallows its own click, wherever it lands (a window capture listener, because the
 * sidebar isn't inside the zone). The mouse is left alone: it reveals the bars on pointerenter,
 * long before any click.
 *
 * Returns the handler to call from pointerenter and pointerdown with the `visible` the zone was
 * rendered with: the first of the two events comes before any reveal has re-rendered it.
 */
function useTapRevealGuard() {
  const disarm = useRef<(() => void) | null>(null);
  useEffect(() => () => disarm.current?.(), []);

  return (e: PointerEvent, visible: boolean) => {
    if (e.pointerType === "mouse" || visible || disarm.current) return;
    const swallow = (click: MouseEvent) => {
      click.preventDefault(); // also cancels a link's navigation
      click.stopPropagation();
      off();
    };
    // A click comes right after the finger lifts; if none does (the tap became a scroll or a
    // long press with no click), stop waiting shortly after the lift.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const lifted = () => {
      clearTimeout(timer);
      timer = setTimeout(off, TAP_CLICK_MS);
    };
    const off = () => {
      clearTimeout(timer);
      window.removeEventListener("click", swallow, true);
      window.removeEventListener("pointerup", lifted, true);
      window.removeEventListener("pointercancel", lifted, true);
      disarm.current = null;
    };
    window.addEventListener("click", swallow, true);
    window.addEventListener("pointerup", lifted, true);
    window.addEventListener("pointercancel", lifted, true);
    disarm.current = off;
  };
}
