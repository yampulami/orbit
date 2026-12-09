import { describe, expect, it } from "vitest";
import { pendingPlans } from "./pending";
import type { Group, Hangout } from "./hangTypes";
import type { Poll } from "./timePolls";

const now = new Date("2026-12-08T12:00:00Z").getTime();
const groups: Group[] = [{ id: "g1", name: "Coffee crew", members: ["You", "Maya", "Leo"], messages: [] }];
const hang = (id: string, d: Partial<Hangout> = {}): Hangout => ({ id, groupId: "g1", title: id, place: "Cafe", when: "2026-12-09T12:00:00Z", by: "Maya", rsvps: {}, ...d } as Hangout);
const poll = (id: string, d: Partial<Poll> = {}): Poll => ({ id, groupId: "g1", title: id, place: "Cafe", minutes: 60, options: ["2026-12-10T12:00:00Z", "2026-12-11T12:00:00Z"], mine: false, votes: {}, ...d });

describe("pendingPlans", () => {
  it("puts what needs your answer in one list and what you are waiting on in the other", () => {
    const out = pendingPlans(
      [hang("theirs"), hang("mine", { by: "You", rsvps: { You: "yes", Maya: "yes" } }), hang("settled", { by: "You", rsvps: { You: "yes", Maya: "yes", Leo: "no" } }), hang("answered", { rsvps: { You: "no" } })],
      groups, [poll("ask"), poll("asked", { mine: true, votes: { You: [0], Leo: [1] } }), poll("voted", { votes: { You: [0] } })], now);
    expect(out.yours.map((p) => p.hangout?.id ?? p.poll!.id)).toEqual(["theirs", "ask"]);
    expect(out.others.map((p) => [p.hangout?.id ?? p.poll!.id, p.waiting])).toEqual([["mine", ["Leo"]], ["asked", ["Maya"]]]);
  });
  it("leaves out what is over, cancelled or in a group you are not in", () => {
    const out = pendingPlans([hang("past", { when: "2026-12-01T12:00:00Z" }), hang("gone", { canceled: true }), hang("elsewhere", { groupId: "g9" })], groups,
      [poll("old", { options: ["2026-12-01T12:00:00Z"] })], now);
    expect(out).toEqual({ yours: [], others: [] });
  });
});
