"use client";

import type { ReactNode } from "react";
import { Slider as SliderPrimitive } from "@base-ui/react/slider";

/**
 * The phone panels' slider (#20, reference picture): a tall rounded track, filled up to a round
 * thumb that can carry a short text (the percent). Track and fill are tints of `--foreground`
 * (no new palette); the thumb has a `--foreground` ring (≥ 3:1 against the track in both
 * themes, WCAG 1.4.11). Track and thumb are 44 px tall (WCAG 2.5.5).
 *
 * A separate component, not the shadcn `Slider` with options: that one is the thin desktop
 * slider, and its look is fixed inside it.
 */
export function PanelSlider({
  thumb,
  thumbProps,
  ...props
}: SliderPrimitive.Root.Props<number> & {
  /** Shown inside the thumb. */
  thumb?: ReactNode;
  /** Passed to the thumb (its aria-label and aria-valuetext reach the focusable input). */
  thumbProps?: SliderPrimitive.Thumb.Props;
}) {
  return (
    <SliderPrimitive.Root thumbAlignment="edge" {...props} className={`w-full ${props.className ?? ""}`}>
      <SliderPrimitive.Control className="relative flex h-11 w-full touch-none items-center select-none data-disabled:opacity-50">
        <SliderPrimitive.Track className="relative h-11 w-full overflow-hidden rounded-full bg-foreground/8 select-none">
          <SliderPrimitive.Indicator className="h-full bg-foreground/12 select-none" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          {...thumbProps}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-reading text-xs tabular-nums text-foreground shadow-md ring-1 ring-foreground/60 select-none has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        >
          {thumb}
        </SliderPrimitive.Thumb>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}
