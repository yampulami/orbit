import { describe, expect, it } from "vitest";
import { tally } from "./timePolls";

const options = ["2026-12-09T20:00:00Z", "2026-12-10T17:00:00Z", "2026-12-11T22:00:00Z"];

describe("counting a vote on times", () => {
  it("counts who can make each and names the one ahead", () => {
    expect(tally({ options, votes: { You: [0, 1, 2], Sam: [1], Ana: [1, 2] } })).toEqual({ counts: [1, 3, 2], leader: 1 });
  });
  it("gives a tie to the earlier time", () => {
    expect(tally({ options, votes: { You: [1, 2], Sam: [2, 1] } }).leader).toBe(1);
  });
  it("has no leader until someone ticks a time", () => {
    expect(tally({ options, votes: { Sam: [] } })).toEqual({ counts: [0, 0, 0], leader: -1 });
  });
});
