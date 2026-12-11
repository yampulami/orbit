import { describe, expect, it } from "vitest";
import type { Person } from "./freeTime";
import { parsePlan } from "./planParse";
import { intersect, isFree, knowledgeOf, match, mergeSpans, openSpans, repeats, scoreOf, timeline, type Participant, type Query } from "./planMatch";

// A Saturday at 8:00.
const now = new Date(2026, 11, 12, 8, 0);
const person = (id: string, busy: [number, number][]): Person => ({ id, name: id, blocks: busy.map(([s, e]) => ({ d: now.getDay(), s, e })) });
const known = (id: string, busy: [number, number][], required = true): Participant => ({ id, name: id, state: "known", required, person: person(id, busy) });
const q: Query = { fromDay: 0, days: 1, duration: 60, earliest: 16 * 60, latest: 22 * 60 };
const hm = (d: Date) => d.getHours() * 60 + d.getMinutes();

describe("intervals", () => {
  it("merges touching stretches and keeps them half open", () => {
    expect(mergeSpans([[300, 360], [360, 420]])).toEqual([[300, 420]]);
    expect(intersect([[300, 360]], [[360, 420]])).toEqual([]);
    expect(openSpans([[300, 360]], 240, 420)).toEqual([[240, 300], [360, 420]]);
  });
});

describe("match", () => {
  it("finds the spec's two shared windows", () => {
    // You free 4-6 and 7-10; Alex 4:30-6:30 and 8-10; Sam 5-7 and 8-9:30.
    const who = [
      known("me", [[1080, 1140]]),
      known("alex", [[960, 990], [1110, 1200]]),
      known("sam", [[960, 1020], [1140, 1200], [1290, 1320]]),
    ];
    const out = match(who, now, q);
    expect(out.map((c) => [hm(c.starts[0]), hm(c.starts[c.starts.length - 1]) + 60]).sort()).toEqual([[1020, 1080], [1200, 1290]]);
    expect(out[0].bucket).toBe("full");
  });
  it("never counts someone unknown as free", () => {
    const out = match([known("me", []), { id: "x", name: "x", state: "unknown", required: true }], now, q);
    expect(out[0].bucket).toBe("confirm");
    expect(out[0].free).toEqual(["me"]);
    expect(out[0].unknown).toEqual(["x"]);
  });
  it("lets an optional person be busy without blocking", () => {
    const who = [known("me", []), known("o", [[960, 1320]], false)];
    const out = match(who, now, q);
    expect(out[0].busy).toEqual(["o"]);
  });
  it("blocks on a required person", () => {
    expect(match([known("me", []), known("a", [[960, 1320]])], now, q)).toEqual([]);
  });
  it("starts on a 15 minute grid and never in the past", () => {
    const late = new Date(2026, 11, 12, 17, 2);
    const out = match([known("me", [])], late, q);
    expect(hm(out[0].starts[0])).toBe(17 * 60 + 15);
  });
  it("agrees with a brute force check", () => {
    const who = [known("me", [[1000, 1050], [1200, 1230]]), known("a", [[975, 990], [1100, 1160]])];
    const got = new Set(match(who, now, { ...q, max: 99 }).flatMap((c) => c.starts.map(hm)));
    const want = new Set<number>();
    for (let t = 960; t + 60 <= 1320; t += 15) if (who.every((w) => isFree(w.person!, new Date(2026, 11, 12, 0, t), 60))) want.add(t);
    expect(got).toEqual(want);
  });
});

describe("the rest", () => {
  it("scores the worked example", () => {
    expect(scoreOf({ attendance: 1, slack: 0, preference: 0.8, transition: 0.6, quality: 1, sooner: 0.9 })).toBeCloseTo(71.5);
    expect(scoreOf({ attendance: 1, slack: 0.5, preference: 0.9, transition: 0.8, quality: 1, sooner: 0.9 })).toBeCloseTo(85.5);
  });
  it("tells known, unknown and hidden apart", () => {
    expect(knowledgeOf(undefined)).toBe("hidden");
    expect(knowledgeOf(person("a", []))).toBe("unknown");
    expect(knowledgeOf(person("a", [[60, 120]]))).toBe("known");
  });
  it("shows no open time for people it knows nothing about", () => {
    const t = timeline([known("me", []), { id: "x", name: "x", state: "hidden", required: true }], now, 960, 1320);
    expect(t.rows[1].free).toEqual([]);
    expect(t.everyone).toEqual([[960, 1320]]);
  });
  it("counts the weeks a repeat works", () => {
    expect(repeats([known("me", [])], new Date(2026, 11, 12, 17), 60)).toBe(4);
  });
});

describe("parsePlan", () => {
  const friends = [{ id: "a", name: "Alex Kim" }, { id: "s", name: "Sam Lee" }, { id: "s2", name: "Sam Ortiz" }];
  it("reads people, length, range and kind", () => {
    const p = parsePlan("Find an hour to study with Alex this week", friends);
    expect(p).toMatchObject({ ids: ["a"], duration: 60, when: "week", kind: "study" });
  });
  it("asks when a name could be two people", () => {
    expect(parsePlan("lunch with sam tomorrow", friends).unclear).toEqual([{ word: "sam", ids: ["s", "s2"] }]);
  });
});
