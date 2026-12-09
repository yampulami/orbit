import { describe, expect, it } from "vitest";
import { conflictOf, eventIcs, matchesInterests, searchEvents } from "./eventTools";
import type { CampusEvent } from "./campusEvents";

const ev = (o: Partial<CampusEvent>): CampusEvent => ({ id: "a", hostId: "h", host: "Library", title: "Jazz night", description: "live music", place: "Hall", startsAt: "2026-12-10T19:00:00", endsAt: "2026-12-10T21:00:00", canceled: false, going: 0, interested: 0, mineHost: false, kind: "official", status: "published", cohosts: [], ...o });

describe("event tools", () => {
  it("finds an overlap with an event you are going to", () => {
    const mine = ev({ id: "b", title: "Chess", mine: "going", startsAt: "2026-12-10T20:00:00", endsAt: "2026-12-10T21:00:00" });
    expect(conflictOf(ev({}), [mine], [])).toBe("Overlaps Chess");
    expect(conflictOf(ev({}), [], [])).toBeNull();
  });
  it("finds an overlap with a class", () => {
    const cls = [{ id: "c", name: "Bio", days: [4], start: "18:30", end: "19:30" }];
    expect(conflictOf(ev({}), [], cls)).toBe("Overlaps your class Bio");
  });
  it("searches by time words and topic", () => {
    const now = new Date("2026-12-09T10:00:00");
    const f = searchEvents("music tomorrow", now)!;
    expect(f(ev({}))).toBe(true);
    expect(f(ev({ startsAt: "2026-12-12T19:00:00" }))).toBe(false);
    expect(f(ev({ description: "talk", title: "Lecture" }))).toBe(false);
    expect(searchEvents("  ", now)).toBeNull();
  });
  it("matches interests and writes a calendar file", () => {
    expect(matchesInterests(ev({}), ["Music"])).toBe(true);
    expect(matchesInterests(ev({}), ["Chess"])).toBe(false);
    expect(eventIcs(ev({}))).toContain("SUMMARY:Jazz night");
  });
});
