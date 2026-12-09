import { describe, expect, it } from "vitest";
import { swipeStep } from "./swipeTabs";

describe("swipeStep", () => {
  it("moves on for a quick sideways swipe", () => {
    expect(swipeStep(-120, 10, 200)).toBe(1);
    expect(swipeStep(120, -20, 200)).toBe(-1);
  });
  it("ignores scrolling, short nudges and slow drags", () => {
    expect(swipeStep(-90, 80, 200)).toBe(0);
    expect(swipeStep(-40, 0, 100)).toBe(0);
    expect(swipeStep(-200, 0, 900)).toBe(0);
  });
});
