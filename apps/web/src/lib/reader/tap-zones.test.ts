import { describe, expect, it } from "vitest";
import { tapAction } from "./tap-zones";

describe("tapAction (owner decision 0: 30 / 40 / 30)", () => {
  it.each([
    [0.1, "prev"],
    [0.29, "prev"],
    [0.3, "chrome"],
    [0.5, "chrome"],
    [0.7, "chrome"],
    [0.71, "next"],
    [0.95, "next"],
  ] as const)("%s → %s", (x, action) => {
    expect(tapAction(x)).toBe(action);
  });
});
