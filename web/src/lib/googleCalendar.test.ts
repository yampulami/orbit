import { describe, expect, it } from "vitest";
import { googleEventsToClasses, worthReading, type GoogleEvent } from "./googleCalendar";

const NOW = new Date(2026, 10, 30, 12, 0);
/** A time written without a zone is read as this device's time, so the tests do not depend on where they run. */
const ev = (over: Partial<GoogleEvent> = {}): GoogleEvent => ({ summary: "Calculus II", location: "Smith 204", recurrence: ["RRULE:FREQ=WEEKLY;BYDAY=MO,WE"], start: { dateTime: "2026-09-07T09:00:00" }, end: { dateTime: "2026-09-07T10:15:00" }, ...over });

describe("googleEventsToClasses", () => {
  it("turns a weekly series into a class", () => {
    expect(googleEventsToClasses([ev()], NOW)).toEqual({ classes: [{ name: "Calculus II", days: [1, 3], start: "09:00", end: "10:15", place: "Smith 204" }], skipped: 0 });
  });
  it("uses the start day when the rule names none, and joins the same class listed once per day", () => {
    const a = ev({ recurrence: ["RRULE:FREQ=WEEKLY"] });
    const b = ev({ recurrence: ["RRULE:FREQ=WEEKLY"], start: { dateTime: "2026-09-09T09:00:00" }, end: { dateTime: "2026-09-09T10:15:00" } });
    expect(googleEventsToClasses([a, b], NOW).classes.map((c) => c.days)).toEqual([[1, 3]]);
  });
  it("leaves out classes from a term that has ended, by date or by count", () => {
    expect(googleEventsToClasses([ev({ recurrence: ["RRULE:FREQ=WEEKLY;UNTIL=20260515T000000Z;BYDAY=MO"] })], NOW).classes).toEqual([]);
    expect(googleEventsToClasses([ev({ recurrence: ["RRULE:FREQ=WEEKLY;COUNT=4;BYDAY=MO"] })], NOW).classes).toEqual([]);
    expect(googleEventsToClasses([ev({ recurrence: ["RRULE:FREQ=WEEKLY;UNTIL=20261215T000000Z;BYDAY=MO"] })], NOW).classes).toHaveLength(1);
  });
  it("counts one-off and all-day events as left out, and ignores cancelled and single changed dates", () => {
    const r = googleEventsToClasses([ev({ recurrence: undefined }), ev({ start: { date: "2026-09-07" }, end: { date: "2026-09-08" } }), ev({ status: "cancelled" }), ev({ recurringEventId: "abc" })], NOW);
    expect(r).toEqual({ classes: [], skipped: 2 });
  });
});

describe("worthReading", () => {
  it("skips holiday and birthday calendars", () => {
    expect(worthReading("en.usa#holiday@group.v.calendar.google.com")).toBe(false);
    expect(worthReading("addressbook#contacts@group.v.calendar.google.com")).toBe(false);
    expect(worthReading("student@caldwell.edu")).toBe(true);
  });
});
