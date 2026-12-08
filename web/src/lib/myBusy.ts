import type { ClassSlot } from "./classes";
import { clockLabel, toMinutes } from "./classes";
import { blocksFromClasses, type Person } from "./freeTime";

/** Everything that makes the student busy: classes (or work hours), plans they are in or have not answered, events they are going to, interested in or hosting,
 *  pod meetups they said yes to, and reminders with a time. Pure: the screens pass in what they already have. */
export type BusyInput = {
  classes: ClassSlot[];
  hangouts: { title: string; when: string; canceled?: boolean; rsvp?: "yes" | "no" | null; visible?: boolean; /** You made it. */ mine?: boolean; /** A public one from a group you are not in. */ open?: boolean; len?: number }[];
  events: { title: string; startsAt: string; endsAt?: string; canceled?: boolean; status?: string; mine?: string; mineHost?: boolean }[];
  reminders: { title: string; date: string; time?: string; done: boolean }[];
  meetups?: { title: string; startsAt: string }[];
};
export type BusyKind = "class" | "hangout" | "event" | "meetup" | "reminder";
/** `maybe` marks something not settled: an invite you have not answered, or an event you are only interested in. */
export type BusyItem = { label: string; kind: BusyKind; start: Date; end: Date; maybe?: boolean };

const HOUR = 3600_000;
/** How long a plan or a meetup is taken to last (they have no end time), matching the week board. */
export const PLAN_MINUTES = 90;
/** An event running longer than this is a drop-in (a week-long drive), not something that fills your day. */
const DROP_IN = 12 * HOUR;

/** Everything dated (all but classes), whenever it is. */
function datedItems(input: BusyInput): BusyItem[] {
  const out: BusyItem[] = [];
  const add = (label: string, kind: BusyKind, start: Date, end: Date, maybe = false) => {
    if (!Number.isNaN(start.getTime()) && end.getTime() > start.getTime()) out.push(maybe ? { label, kind, start, end, maybe } : { label, kind, start, end });
  };
  const after = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60000);
  for (const h of input.hangouts) {
    if (h.canceled || h.visible === false || h.rsvp === "no") continue;
    const sure = h.rsvp === "yes" || !!h.mine;
    if (!sure && h.open) continue; // anyone can see it, but nobody asked you
    const s = new Date(h.when);
    add(h.title, "hangout", s, after(s, h.len ?? PLAN_MINUTES), !sure);
  }
  for (const e of input.events) {
    if (e.canceled || e.status === "removed" || e.status === "rejected" || (e.status && e.status !== "published" && !e.mineHost)) continue;
    if (!(e.mine === "going" || e.mine === "interested" || e.mineHost)) continue;
    const s = new Date(e.startsAt);
    const end = e.endsAt ? new Date(e.endsAt) : after(s, 120);
    if (end.getTime() - s.getTime() > DROP_IN) continue;
    add(e.title, "event", s, end, e.mine === "interested" && !e.mineHost);
  }
  for (const m of input.meetups ?? []) {
    const s = new Date(m.startsAt);
    add(m.title, "meetup", s, after(s, PLAN_MINUTES));
  }
  for (const r of input.reminders) {
    if (r.done || !r.time) continue;
    const [y, mo, d] = r.date.split("-").map(Number);
    const [h, m] = r.time.split(":").map(Number);
    const s = new Date(y, mo - 1, d, h, m);
    add(r.title, "reminder", s, after(s, 30));
  }
  return out;
}

const bySoonest = (a: BusyItem, b: BusyItem) => a.start.getTime() - b.start.getTime();

/** Everything that overlaps a stretch of time, soonest first, classes included. This is the answer to "am I free then?". */
export function busyBetween(input: BusyInput, from: Date, to: Date): BusyItem[] {
  const out = datedItems(input).filter((i) => i.start < to && i.end > from);
  for (let day = new Date(from.getFullYear(), from.getMonth(), from.getDate()); day < to; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
    for (const c of input.classes) {
      if (!c.days.includes(day.getDay())) continue;
      const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, toMinutes(c.start));
      const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, toMinutes(c.end));
      if (start < to && end > from) out.push({ label: c.name, kind: "class", start, end });
    }
  }
  return out.sort(bySoonest);
}

/** What is on during one calendar day, soonest first. */
export const busyOn = (input: BusyInput, day: Date): BusyItem[] =>
  busyBetween(input, new Date(day.getFullYear(), day.getMonth(), day.getDate()), new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1));

/** What really stops you from taking a plan then: classes, plans you are in, events you are going to and meetups. Maybes and reminders do not. */
export const clashesWith = (input: BusyInput, start: Date, minutes = PLAN_MINUTES): BusyItem[] =>
  busyBetween(input, start, new Date(start.getTime() + minutes * 60000)).filter((i) => !i.maybe && i.kind !== "reminder");

/** The dated things in the next `days` days (not classes, which repeat weekly). */
export function datedBusy(input: BusyInput, now: Date, days = 15): BusyItem[] {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return datedItems(input).filter((i) => i.start < to && i.end > from).sort(bySoonest);
}

/** The student as the free-time engine sees them. Classes repeat weekly; everything else has a real date, looked at over the next `days` days. */
export function buildMyBusy(input: BusyInput, now: Date, days = 15, maybes = true): Person {
  const dated = datedBusy(input, now, days).filter((i) => maybes || !i.maybe).map((i) => ({ start: i.start, end: i.end }));
  return { id: "me", name: "You", blocks: blocksFromClasses(input.classes), dated };
}

/** The nearest thing of yours before and after a time on the same day, to say what the time is squeezed between. */
export function around(input: BusyInput, start: Date, end: Date): { before?: BusyItem; after?: BusyItem } {
  const day = busyOn(input, start);
  const before = day.filter((i) => i.end <= start).sort((a, b) => b.end.getTime() - a.end.getTime())[0];
  return { before, after: day.find((i) => i.start >= end) };
}

/** "4:15 PM" for a moment. */
export const clockOf = (d: Date) => clockLabel(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);

/** One line per thing, for "what counts as busy today". */
export const describeBusy = (it: BusyItem) => `${clockOf(it.start)} to ${clockOf(it.end)} ${it.label}`;
