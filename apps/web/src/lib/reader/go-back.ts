import type { Locator } from "@reader/shared";

/** Where reading was before a jump: what "Go back" returns to. */
export type ReturnPoint = { locator: Locator; charOffset: number };

/**
 * The return point for a jump that is about to happen. While the "Go back" pill from an earlier
 * jump is still up, that jump's point is kept, so A → B → "Go back" returns to where reading was
 * before A, not to A. Otherwise the point is where the reader is now (null if not yet known).
 */
export function nextReturnPoint(existing: ReturnPoint | null, pillVisible: boolean, here: ReturnPoint | null): ReturnPoint | null {
  return existing && pillVisible ? existing : here;
}
