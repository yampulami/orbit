import { describe, expect, it } from "vitest";
import { comingUp } from "./comingUp";
import { pendingPlans } from "./pending";
import type { Group, Hangout } from "./hangTypes";

const now = new Date(2026, 11, 8, 9, 0);
const groups: Group[] = [{ id: "g1", name: "Coffee crew", members: ["You", "Maya", "Leo"], messages: [] }];
const hang = (id: string, day: number, d: Partial<Hangout> = {}): Hangout => ({ id, groupId: "g1", title: id, place: "Cafe", when: new Date(2026, 11, day, 17).toISOString(), by: "Maya", rsvps: { You: "yes" }, ...d } as Hangout);

describe("comingUp", () => {
  const hangouts = [hang("mine", 9, { by: "You", rsvps: { You: "yes", Maya: "yes" } }), hang("going", 8), hang("unanswered", 8, { rsvps: {} }), hang("declined", 9, { rsvps: { You: "no" } })];
  const out = comingUp({ now, groups, hangouts, tasks: [], reminders: [], others: pendingPlans(hangouts, groups, [], now.getTime()).others, limit: Infinity });

  it("lists settled plans by day, leaving the unanswered ones for the section above", () => {
    expect(out.days.map((d) => [d.label, d.items.map((i) => i.title)])).toEqual([["Today", ["going"]], ["Tomorrow", ["mine", "declined"]]]);
  });
  it("says who you are waiting for, and opens the chat", () => {
    const [mine, declined] = out.days[1].items;
    expect(mine.sub).toBe("Cafe · Coffee crew · Waiting for Leo");
    expect(mine).toMatchObject({ to: "/app/chats?tab=groups", state: { group: "g1" } });
    expect(declined.sub).toContain("You can’t make it");
  });
});
