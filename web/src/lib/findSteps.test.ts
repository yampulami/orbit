import { describe, expect, it } from "vitest";
import { findSteps } from "./findSteps";

describe("findSteps", () => {
  it("asks a new student for classes, a friend and sharing, in that order", () => {
    expect(findSteps({ classes: 0, friends: 0, sharing: false, canShare: true })).toEqual([{ id: "classes", done: false }, { id: "friend", done: false }, { id: "share", done: false }]);
  });
  it("is finished once all three are there", () => {
    expect(findSteps({ classes: 4, friends: 2, sharing: true, canShare: true }).every((s) => s.done)).toBe(true);
  });
  it("leaves sharing out when it cannot be offered", () => {
    expect(findSteps({ classes: 0, friends: 0, sharing: false, canShare: false }).map((s) => s.id)).toEqual(["classes", "friend"]);
  });
});
