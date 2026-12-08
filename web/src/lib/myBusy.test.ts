import { describe, expect, it } from "vitest";
import { around, buildMyBusy, busyOn, clashesWith, datedBusy, type BusyInput } from "./myBusy";
import { commonFree, freeNow } from "./freeTime";

const at = (h: number, m = 0, day = 28) => new Date(2026, 9, day, h, m); // Wednesday
const base: BusyInput = { classes: [], hangouts: [], events: [], reminders: [] };
const names = (i: BusyInput, d = at(9)) => busyOn(i, d).map((x) => x.label);

describe("what counts as busy", () => {
  it("counts classes on their weekdays only", () => {
    const i = { ...base, classes: [{ id: "1", name: "Physics", days: [3], start: "11:30", end: "12:45" }, { id: "2", name: "Art", days: [4], start: "09:00", end: "10:00" }] };
    expect(names(i)).toEqual(["Physics"]);
  });
  it("counts hangouts unless turned down, cancelled or not yours", () => {
    const h = (title: string, extra = {}) => ({ title, when: at(18).toISOString(), ...extra });
    const i = { ...base, hangouts: [h("Coffee"), h("Skipped", { rsvp: "no" as const }), h("Called off", { canceled: true }), h("Other group", { visible: false }), h("Said yes", { rsvp: "yes" as const })] };
    expect(names(i)).toEqual(["Coffee", "Said yes"]);
  });
  it("counts events going to, interested in and hosting, but not ones you ignored or that were cancelled", () => {
    const e = (title: string, extra = {}) => ({ title, startsAt: at(15).toISOString(), status: "published", ...extra });
    const i = { ...base, events: [e("Going", { mine: "going" }), e("Maybe", { mine: "interested" }), e("Mine", { mineHost: true }), e("Nothing"), e("Cancelled", { mine: "going", canceled: true })] };
    expect(names(i)).toEqual(["Going", "Maybe", "Mine"]);
  });
  it("counts reminders that have a time and are not done, for half an hour", () => {
    const i = { ...base, reminders: [{ title: "Call mom", date: "2026-10-28", time: "17:00", done: false }, { title: "No time", date: "2026-10-28", done: false }, { title: "Done", date: "2026-10-28", time: "18:00", done: true }] };
    const [only] = busyOn(i, at(9));
    expect(names(i)).toEqual(["Call mom"]);
    expect(only.end.getTime() - only.start.getTime()).toBe(30 * 60000);
  });
});

describe("free time from everything", () => {
  const i: BusyInput = {
    classes: [{ id: "1", name: "Physics", days: [3], start: "11:30", end: "12:45" }],
    hangouts: [],
    events: [{ title: "Career fair", startsAt: at(14).toISOString(), endsAt: at(16).toISOString(), status: "published", mine: "interested" }],
    reminders: [],
  };
  it("is not free during a class or an event you are interested in", () => {
    const me = buildMyBusy(i, at(8));
    expect(freeNow(me, at(12))).toBeNull();
    expect(freeNow(me, at(15))).toBeNull();
    expect(freeNow(me, at(13))!.minutes).toBe(60); // 12:45 is class end, event at 14:00
  });
  it("leaves the gaps between them as common free time", () => {
    const w = commonFree([buildMyBusy(i, at(8))], at(8), { days: 1, min: 60 });
    expect(w.map((x) => [x.start.getHours() * 60 + x.start.getMinutes(), x.end.getHours() * 60 + x.end.getMinutes()])).toEqual([[480, 690], [765, 840], [960, 1320]]);
  });
});

describe("not free when you are not", () => {
  const plan = (title: string, extra = {}) => ({ title, when: at(18).toISOString(), ...extra });
  it("ignores a public plan nobody asked you to, until you join it", () => {
    expect(names({ ...base, hangouts: [plan("Open frisbee", { open: true })] })).toEqual([]);
    expect(names({ ...base, hangouts: [plan("Open frisbee", { open: true, rsvp: "yes" })] })).toEqual(["Open frisbee"]);
  });
  it("counts pod meetups you said yes to", () => {
    const i = { ...base, meetups: [{ title: "Test drive", startsAt: at(10).toISOString() }] };
    expect(freeNow(buildMyBusy(i, at(8)), at(11))).toBeNull();
  });
  it("counts an event that began the day before and is still running", () => {
    const i = { ...base, events: [{ title: "Hack night", startsAt: at(23, 0, 27).toISOString(), endsAt: at(10).toISOString(), mine: "going" }] };
    expect(names(i)).toEqual(["Hack night"]);
    expect(freeNow(buildMyBusy(i, at(9)), at(9))).toBeNull();
  });
  it("does not let a drop-in that runs for days fill them, or a removed event you host count", () => {
    const i = { ...base, events: [{ title: "Book drive", startsAt: at(9).toISOString(), endsAt: at(17, 0, 31).toISOString(), mine: "going" }, { title: "Pulled", startsAt: at(9).toISOString(), status: "removed", mineHost: true }] };
    expect(names(i)).toEqual([]);
  });
  it("marks what is not settled, and can leave it out", () => {
    const i = { ...base, hangouts: [plan("Invite")], events: [{ title: "Talk", startsAt: at(14).toISOString(), mine: "interested" }] };
    expect(busyOn(i, at(9)).map((x) => !!x.maybe)).toEqual([true, true]);
    expect(buildMyBusy(i, at(8)).dated).toHaveLength(2);
    expect(buildMyBusy(i, at(8), 15, false).dated).toHaveLength(0);
  });
  it("blocks a new plan over a class or a settled plan, but not over a maybe or a reminder", () => {
    const i: BusyInput = {
      classes: [{ id: "1", name: "Physics", days: [3], start: "11:30", end: "12:45" }],
      hangouts: [plan("Dinner", { mine: true }), { title: "Invite", when: at(15).toISOString() }],
      events: [], reminders: [{ title: "Call mom", date: "2026-10-28", time: "09:00", done: false }],
    };
    expect(clashesWith(i, at(12), 60).map((x) => x.label)).toEqual(["Physics"]);
    expect(clashesWith(i, at(19), 60).map((x) => x.label)).toEqual(["Dinner"]);
    expect(clashesWith(i, at(15), 60)).toEqual([]);
    expect(clashesWith(i, at(9), 60)).toEqual([]);
    expect(clashesWith(i, at(12, 45), 60)).toEqual([]);
  });
  it("says what sits either side of a time", () => {
    const i = { ...base, classes: [{ id: "1", name: "Physics", days: [3], start: "09:00", end: "10:00" }], hangouts: [plan("Dinner", { mine: true })] };
    const near = around(i, at(13), at(14));
    expect([near.before?.label, near.after?.label]).toEqual(["Physics", "Dinner"]);
  });
  it("sends friends only the coming two weeks", () => {
    const i = { ...base, meetups: [{ title: "Soon", startsAt: at(10, 0, 30).toISOString() }, { title: "Far", startsAt: new Date(2026, 11, 1).toISOString() }] };
    expect(datedBusy(i, at(8)).map((x) => x.label)).toEqual(["Soon"]);
  });
});
