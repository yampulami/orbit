import { describe, expect, it } from "vitest";
import { clashes, columns, itemsFor, overdue, type Item } from "./planItems";

const item = (key: string, start: number, len = 60, extra: Partial<Item> = {}): Item => ({ key, id: key, source: "plan", title: key, day: "d", start, len, ...extra });
const NOTHING = { groups: [], hangouts: [], classes: [], events: [], reminders: [], tasks: [] };
const SHOW = { hidden: [], allEvents: false, declined: false };

describe("columns", () => {
  it("puts things that overlap side by side", () => {
    const { placed } = columns([item("a", 600), item("b", 630)]);
    expect(placed.map((p) => [p.item.key, p.col, p.cols])).toEqual([["a", 0, 2], ["b", 1, 2]]);
  });
  it("lets one that starts as another ends take the full width", () => {
    expect(columns([item("a", 600), item("b", 660)]).placed.map((p) => p.cols)).toEqual([1, 1]);
  });
  it("counts the rest when too many happen at once, losing none", () => {
    const { placed, overflow } = columns(["a", "b", "c", "d", "e"].map((k) => item(k, 600)));
    expect(placed).toHaveLength(2);
    expect(overflow[0].hidden).toHaveLength(3);
  });
});

describe("clashes", () => {
  const cls = item("class", 660, 60, { source: "class" });
  it("finds a partial overlap", () => expect(clashes([cls], 630, 45)).toHaveLength(1));
  it("does not count touching ends", () => expect(clashes([cls], 720, 60)).toHaveLength(0));
  it("ignores reminders and declined plans", () => {
    expect(clashes([item("r", 660, 30, { source: "reminder" }), item("n", 660, 60, { answer: "no" })], 660, 60)).toHaveLength(0);
  });
});

describe("itemsFor", () => {
  const days = [new Date(2026, 11, 10)];
  const event = (id: string, mine?: "going") => ({ id, title: id, startsAt: new Date(2026, 11, 10, 18).toISOString(), canceled: false, status: "published", mine, mineHost: false, place: "" }) as never;
  it("shows only the campus events you joined unless asked for all", () => {
    const o = { ...NOTHING, days, events: [event("joined", "going"), event("other")] };
    expect(itemsFor(o, SHOW).get(days[0].toDateString())!.map((i) => i.id)).toEqual(["joined"]);
    expect(itemsFor(o, { ...SHOW, allEvents: true }).get(days[0].toDateString())).toHaveLength(2);
  });
  it("hides a switched-off source", () => {
    const o = { ...NOTHING, days, reminders: [{ id: "r", title: "r", date: "2026-12-10", done: false }] };
    expect(itemsFor(o, SHOW).get(days[0].toDateString())).toHaveLength(1);
    expect(itemsFor(o, { ...SHOW, hidden: ["reminder"] }).get(days[0].toDateString())).toHaveLength(0);
  });
});

describe("overdue", () => {
  const now = new Date(2026, 11, 10, 12);
  const r = (id: string, date: string, time?: string) => ({ id, title: id, date, time, done: false });
  it("counts a passed time, not a later one today or an untimed one today", () => {
    expect(overdue([r("old", "2026-10-28"), r("am", "2026-12-10", "09:00"), r("pm", "2026-12-10", "15:00"), r("today", "2026-12-10")], now).map((x) => x.id)).toEqual(["old", "am"]);
  });
});
