/** Everything that can sit on your calendar, put into one shape so the grid, the day list and the details all agree. */
import { isVisible, YOU, type Group, type Hangout } from "./hangouts";
import { classesOn, toMinutes, type ClassSlot } from "./classes";
import { fromYmd, ymd, type Reminder } from "./reminders";
import type { CampusEvent } from "./campusEvents";
import type { Task } from "./roommates";

export type Source = "plan" | "class" | "event" | "reminder" | "chore";
export type Answer = "pending" | "yes" | "no";

export type Item = {
  /** Unique on the calendar (a class has one per day). */
  key: string;
  /** The id of the thing itself. */
  id: string;
  source: Source;
  title: string;
  place?: string;
  /** The day, as Date.toDateString(). */
  day: string;
  /** Minutes after midnight. Missing means it has no set time, or runs all day. */
  start?: number;
  len: number;
  answer?: Answer;
  done?: boolean;
  /** A campus event you have not said anything about. */
  unjoined?: boolean;
};

/** An event at least this long is shown as all day: as a block it would cover everything beside it. */
const LONG = 300;
const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

type Input = { days: Date[]; groups: Group[]; hangouts: Hangout[]; classes: ClassSlot[]; events: CampusEvent[]; reminders: Reminder[]; tasks: Task[] };
export type Show = { hidden: Source[]; allEvents: boolean; declined: boolean };

export function itemsFor(o: Input, show: Show): Map<string, Item[]> {
  const out = new Map<string, Item[]>(o.days.map((d) => [d.toDateString(), []]));
  const on = (s: Source) => !show.hidden.includes(s);
  const put = (i: Item) => { out.get(i.day)?.push(i); };

  if (on("plan")) for (const h of o.hangouts) {
    if (h.canceled || !isVisible(h, o.groups)) continue;
    const answer: Answer = h.rsvps[YOU] ?? "pending";
    if (answer === "no" && !show.declined) continue;
    const w = new Date(h.when);
    put({ key: `h-${h.id}`, id: h.id, source: "plan", title: h.title, place: h.place, day: w.toDateString(), start: minutesOf(w), len: h.len ?? 90, answer });
  }
  if (on("class")) for (const d of o.days) for (const c of classesOn(o.classes, d)) {
    put({ key: `c-${c.id}-${ymd(d)}`, id: c.id, source: "class", title: c.name, place: c.place, day: d.toDateString(), start: toMinutes(c.start), len: toMinutes(c.end) - toMinutes(c.start) });
  }
  if (on("event")) for (const e of o.events) {
    if (e.canceled || e.status !== "published") continue;
    const joined = !!e.mine || e.mineHost;
    if (!joined && !show.allEvents) continue;
    const s = new Date(e.startsAt);
    const len = e.endsAt ? Math.max(30, Math.round((new Date(e.endsAt).getTime() - s.getTime()) / 60000)) : 60;
    put({ key: `e-${e.id}`, id: e.id, source: "event", title: e.title, place: e.place, day: s.toDateString(), start: len >= LONG ? undefined : minutesOf(s), len, unjoined: !joined });
  }
  if (on("reminder")) for (const r of o.reminders) {
    put({ key: `r-${r.id}`, id: r.id, source: "reminder", title: r.title, day: fromYmd(r.date).toDateString(), start: r.time ? toMinutes(r.time) : undefined, len: 30, done: r.done });
  }
  if (on("chore")) for (const t of o.tasks) {
    if (!t.due || t.assignee !== YOU) continue;
    put({ key: `t-${t.id}`, id: t.id, source: "chore", title: t.title, day: fromYmd(t.due).toDateString(), len: 0, done: t.done });
  }
  // All-day first, then by start, longer first, then a stable order.
  for (const list of out.values()) list.sort((a, b) => (a.start ?? -1) - (b.start ?? -1) || b.len - a.len || a.key.localeCompare(b.key));
  return out;
}

export type Placed = { item: Item; col: number; cols: number };
export type Overflow = { start: number; len: number; col: number; cols: number; hidden: Item[] };
/** The shortest a block is drawn, in minutes, so a short one can still be read and pressed. */
export const MIN_BLOCK = 40;
const endOf = (i: Item) => i.start! + Math.max(i.len, MIN_BLOCK);

/** Side by side columns for things that overlap. Each takes the first free column; past `max` at once the rest are counted in a "+N" block. */
export function columns(list: Item[], max = 3): { placed: Placed[]; overflow: Overflow[] } {
  const timed = list.filter((i) => i.start !== undefined).sort((a, b) => a.start! - b.start! || b.len - a.len || a.key.localeCompare(b.key));
  const placed: Placed[] = [], overflow: Overflow[] = [];
  let cluster: { item: Item; col: number }[] = [], clusterEnd = -1;
  const close = () => {
    const peak = Math.max(0, ...cluster.map((c) => c.col + 1));
    const cols = Math.min(peak, max);
    // With more than fit, the last column becomes the "+N" block.
    const keep = peak > max ? max - 1 : max;
    placed.push(...cluster.filter((c) => c.col < keep).map((c) => ({ ...c, cols })));
    const rest = cluster.filter((c) => c.col >= keep).map((c) => c.item);
    if (rest.length) {
      const start = Math.min(...rest.map((i) => i.start!));
      overflow.push({ start, len: Math.max(...rest.map(endOf)) - start, col: keep, cols, hidden: rest });
    }
    cluster = [];
  };
  for (const item of timed) {
    if (cluster.length && item.start! >= clusterEnd) { close(); clusterEnd = -1; }
    const taken = new Set(cluster.filter((c) => endOf(c.item) > item.start!).map((c) => c.col));
    let col = 0;
    while (taken.has(col)) col++;
    cluster.push({ item, col });
    clusterEnd = Math.max(clusterEnd, endOf(item));
  }
  if (cluster.length) close();
  return { placed, overflow };
}

/** What a new time would run into. Half-open: ending at 12 does not clash with starting at 12. Reminders and things you declined never block. */
export function clashes(list: Item[], start: number, len: number): Item[] {
  return list.filter((i) => i.start !== undefined && i.source !== "reminder" && i.source !== "chore" && i.answer !== "no" && !i.unjoined && i.start < start + len && i.start + i.len > start);
}

/** Open reminders whose time has passed. One with no time is due until the day ends. Oldest first. */
export function overdue(reminders: Reminder[], now: Date): Reminder[] {
  const due = (r: Reminder) => {
    const d = fromYmd(r.date);
    const m = r.time ? toMinutes(r.time) : 24 * 60 - 1;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(m / 60), m % 60).getTime();
  };
  return reminders.filter((r) => !r.done && due(r) < now.getTime()).sort((a, b) => due(a) - due(b));
}
