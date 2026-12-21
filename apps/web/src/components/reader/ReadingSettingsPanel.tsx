"use client";

import { useState } from "react";
import type { FontId } from "@reader/shared";
import { FONT_STACKS } from "@/lib/reader/foliate/styles";
import { TEXT_SIZE, useReaderSettings } from "@/lib/settings";
import { FONTS } from "./AppearanceMenu";
import { PanelSlider } from "./PanelSlider";
import { PillRadioGroup } from "./PillRadioGroup";

/** Each font pill is drawn in its own typeface, as in the desktop Aa menu. */
const OPTIONS = FONTS.map(({ id, label }) => ({
  id,
  label,
  style: id === "publisher" ? undefined : { fontFamily: FONT_STACKS[id] },
}));

/**
 * The phone's reading settings panel (#20): a text-size slider between a small and a large "A",
 * with the value, and a row of font pills.
 *
 * While the slider is dragged only the shown value follows the thumb; the setting (and with it
 * the book's re-layout) changes when it is released or stepped by a key. Re-laying out the
 * whole book on every drag step would be slow and make the page jump about under the finger.
 */
export function ReadingSettingsPanel() {
  const { textSize, font, set } = useReaderSettings();
  const [drag, setDrag] = useState<number | null>(null);
  const size = drag ?? textSize;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="mb-2 flex items-baseline justify-between">
          <p className="text-sm font-medium text-foreground">
            Text size
          </p>
          <span data-testid="mobile-text-size" className="text-sm tabular-nums text-muted-foreground">
            {size}%
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span aria-hidden className="w-4 text-center font-serif text-sm text-muted-foreground">
            A
          </span>
          <PanelSlider
            className="min-w-0 flex-1"
            min={TEXT_SIZE.min}
            max={TEXT_SIZE.max}
            step={TEXT_SIZE.step}
            value={size}
            onValueChange={(v) => setDrag(v)}
            onValueCommitted={(v) => {
              set({ textSize: v });
              setDrag(null);
            }}
            thumbProps={{ "aria-label": "Text size", "aria-valuetext": `${size}%` }}
          />
          <span aria-hidden className="w-4 text-center font-serif text-xl text-muted-foreground">
            A
          </span>
        </div>
      </div>
      <PillRadioGroup label="Font" options={OPTIONS} value={font} onChange={(id) => set({ font: id as FontId })} />
    </div>
  );
}
