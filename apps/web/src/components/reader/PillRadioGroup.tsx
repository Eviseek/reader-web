"use client";

import { useId, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";

export type PillOption = { id: string; label: string; style?: CSSProperties };

/**
 * A titled, horizontally scrolling row of pills, one of which is chosen (the phone panels, #20).
 * The visible title names the group. It follows the ARIA radio group pattern: one Tab stop (the
 * checked pill, else the first), and the arrow keys (plus Home/End) move to a pill and choose it.
 * The checked pill is filled; the others are outlined, so the state isn't told by colour alone.
 * Each pill is 44 px tall (WCAG 2.5.5). On mount the checked pill is scrolled into view.
 */
export function PillRadioGroup({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: PillOption[];
  value: string | null;
  onChange(id: string): void;
}) {
  const titleId = useId();
  const rowRef = useRef<HTMLDivElement>(null);
  const pills = useRef<(HTMLButtonElement | null)[]>([]);
  const checked = options.findIndex((o) => o.id === value);
  const tabStop = checked === -1 ? 0 : checked;

  // Centre the checked pill in the row when the panel opens. Set on the row itself, not
  // scrollIntoView(), which could also scroll the page or the panel.
  useLayoutEffect(() => {
    const row = rowRef.current;
    const pill = pills.current[tabStop];
    if (!row || !pill) return;
    row.scrollLeft = pill.offsetLeft - (row.clientWidth - pill.offsetWidth) / 2;
    // Only on mount: later the user scrolls, and focus() scrolls a pill reached by keys into view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = options.length - 1;
    const from = pills.current.findIndex((p) => p === e.target);
    if (from === -1) return;
    const to =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? (from + 1) % options.length
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? (from - 1 + options.length) % options.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : null;
    if (to === null) return;
    // Also keeps the page-turn keys (page-keys.ts) and the row's own scrolling out of it.
    e.preventDefault();
    pills.current[to]?.focus();
    onChange(options[to].id);
  };

  return (
    <div>
      <p id={titleId} className="mb-2 text-sm font-medium text-foreground">
        {label}
      </p>
      <div
        ref={rowRef}
        role="radiogroup"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        // Bleeds to the panel's edges (-mx-4 px-4), so a pill cut off at the edge hints at more.
        className="relative -mx-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4 py-1 [scrollbar-width:none]"
      >
        {options.map((o, i) => {
          const on = i === checked;
          return (
            <button
              key={o.id}
              ref={(el) => {
                pills.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={i === tabStop ? 0 : -1}
              onClick={() => onChange(o.id)}
              style={o.style}
              className={`h-11 shrink-0 rounded-full border px-4 text-sm whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
                on
                  ? "border-foreground bg-foreground text-reading"
                  : "border-foreground/60 text-foreground hover:bg-foreground/5"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
