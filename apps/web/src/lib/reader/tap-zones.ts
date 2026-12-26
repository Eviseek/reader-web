/** What a tap on the page does on a phone (#22). */
export type TapAction = "prev" | "next" | "chrome";

/** Owner decision 0: the left 30 % of the page goes back, the right 30 % forward. */
const PREV_BELOW = 0.3;
const NEXT_ABOVE = 0.7;

/**
 * The action for a tap at `x`, a fraction (0–1) of the book area's width. The middle 40 %,
 * both bounds included, toggles the bars.
 */
export function tapAction(x: number): TapAction {
  if (x < PREV_BELOW) return "prev";
  if (x > NEXT_ABOVE) return "next";
  return "chrome";
}
