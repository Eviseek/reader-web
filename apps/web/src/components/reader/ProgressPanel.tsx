"use client";

import { useReaderContext } from "./reader-context";
import { PanelSlider } from "./PanelSlider";
import type { useSliderJump } from "./use-slider-jump";

/**
 * The phone's progress panel (#20): the count in a pill (`142 / 192`) and a wide slider whose
 * round thumb shows how far into the book that page is (`74%`). No arrow buttons.
 *
 * The slider state comes from the bar (`useSliderJump`), which also feeds the hidden-bars corner
 * count, so the two never disagree after a jump (the target page is held until the reader moves).
 */
export function ProgressPanel({ slider }: { slider: ReturnType<typeof useSliderJump> }) {
  const { book, relocate } = useReaderContext();
  const { shown, total, at, onValueChange, onValueCommitted } = slider;
  const totalChars = book.pageMap.totalChars;
  const percent = totalChars > 0 ? Math.round((at / totalChars) * 100) : 0;

  return (
    <div className="flex flex-col items-center gap-4">
      <p data-testid="page-count" className="rounded-full bg-foreground/8 px-5 py-2 text-base tabular-nums text-foreground">
        {relocate ? `${shown} / ${total}` : "–"}
      </p>
      <PanelSlider
        data-testid="progress-slider"
        min={1}
        max={total}
        step={1}
        // A tenth of the book per Page Up/Down, so keyboard users can cross it in a few steps.
        largeStep={Math.max(1, Math.round(total / 10))}
        value={shown}
        disabled={!relocate}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
        thumb={<span data-testid="progress-percent">{percent}%</span>}
        thumbProps={{ "aria-label": "Page", "aria-valuetext": `Page ${shown} of ${total}` }}
      />
    </div>
  );
}
