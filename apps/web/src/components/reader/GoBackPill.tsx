"use client";

import { useEffect, useRef, useState } from "react";
import { Undo2, X } from "lucide-react";

/** How long the pill stays when nobody interacts with it. */
export const GO_BACK_PILL_MS = 5000;

/**
 * "Go back" offered after a jump, centred at the bottom of the book area (above the bottom bar,
 * and not inside it, so hiding the bars leaves it alone). It dismisses itself after 5 s; the
 * timer is paused while the pointer is over it or focus is inside it (WCAG 2.2.1), and starts
 * over when the pointer or focus leaves. If focus was inside it when it goes (✕ or the timer),
 * the caller moves focus to the book area.
 */
export function GoBackPill({ onGoBack, onDismiss }: { onGoBack(): void; onDismiss(hadFocus: boolean): void }) {
  const [hovered, setHovered] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  // Whether focus is inside the pill as it goes, so the caller can move it somewhere useful
  // instead of letting it fall to <body>.
  const leave = () => onDismiss(!!root.current?.contains(document.activeElement));
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  const dismiss = useRef(leave);
  useEffect(() => {
    dismiss.current = leave;
  });

  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => dismiss.current(), GO_BACK_PILL_MS);
    return () => clearTimeout(t);
  }, [paused]);

  return (
    <div
      ref={root}
      role="status"
      data-testid="go-back-pill"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full border bg-reading py-1 pl-3 pr-1 text-sm shadow-md"
    >
      <button
        type="button"
        onClick={onGoBack}
        className="flex items-center gap-1.5 rounded-full px-1 py-0.5 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Undo2 aria-hidden className="size-4" />
        Go back
      </button>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={leave}
        className="flex size-7 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
