import { YOU, type Group, type Hangout } from "./hangTypes";
import { buildUpcoming } from "./upcoming";
import type { Pending } from "./pending";
import type { Reminder } from "./reminders";
import type { Task } from "./roommates";

export type Coming = { id: string; title: string; time: string; sub: string; to: string; state?: Record<string, unknown>; reminderId?: string; pin?: { kind: "hangout" | "chore" | "reminder"; id: string } };

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const clock = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const names = (list: string[]) => (list.length > 3 ? `${list.length} people` : list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0]);

function dayName(d: Date, now: Date) {
  const away = Math.round((startOfDay(d) - startOfDay(now)) / 86400000);
  return away === 0 ? "Today" : away === 1 ? "Tomorrow" : d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
}

/** The one list on Plans, by day. Plans still waiting for your answer are left out, since they sit above it. */
export function comingUp(o: { now: Date; groups: Group[]; hangouts: Hangout[]; tasks: Task[]; reminders: Reminder[]; others: Pending[]; limit: number }): { days: { label: string; items: Coming[] }[]; total: number } {
  const chat = (groupId?: string) => (groupId && o.groups.some((g) => g.id === groupId) ? { to: "/app/chats?tab=groups", state: { group: groupId } } : undefined);
  const found: { at: number; day: string; item: Coming }[] = [];

  for (const u of buildUpcoming(o)) {
    if (u.kind === "class" || (u.kind === "hangout" && u.tag === "answer")) continue;
    const id = u.reminderId ?? u.id.slice(2);
    const when = u.when;
    const day = u.tag === "overdue" ? "Overdue" : when ? dayName(when, o.now) : "Any time";
    const at = u.tag === "overdue" ? 0 : when?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const item: Coming = { id: u.id, title: u.title, time: "", sub: u.sub, to: u.to, state: u.state, reminderId: u.reminderId, pin: { kind: u.kind, id } };
    if (u.kind === "hangout") {
      const h = o.hangouts.find((x) => x.id === id)!;
      const waiting = o.others.find((p) => p.hangout?.id === id)?.waiting ?? [];
      item.time = clock(when!);
      item.sub = [h.place, o.groups.find((g) => g.id === h.groupId)?.name, h.rsvps[YOU] === "no" ? "You can’t make it" : waiting.length ? `Waiting for ${names(waiting)}` : ""].filter(Boolean).join(" · ");
      Object.assign(item, chat(h.groupId));
    } else if (u.kind === "reminder") {
      item.time = o.reminders.find((r) => r.id === id)?.time ? clock(when!) : "";
      item.sub = u.tag === "overdue" ? u.sub : "Reminder";
    }
    found.push({ at, day, item });
  }

  // Votes you sent are not plans yet, but they are yours to settle.
  for (const p of o.others) {
    if (!p.poll) continue;
    const when = new Date(p.at);
    const state = p.waiting.length ? `Waiting for ${names(p.waiting)} to vote` : "Everyone voted. Lock a time in";
    found.push({ at: when.getTime(), day: dayName(when, o.now), item: { id: `p-${p.poll.id}`, title: p.poll.title, time: "Vote", sub: [state, o.groups.find((g) => g.id === p.poll!.groupId)?.name].filter(Boolean).join(" · "), to: "/app/chats?tab=groups", state: { group: p.poll.groupId } } });
  }

  found.sort((a, b) => a.at - b.at);
  const days: { label: string; items: Coming[] }[] = [];
  for (const f of found.slice(0, o.limit)) {
    const row = days.find((d) => d.label === f.day);
    if (row) row.items.push(f.item); else days.push({ label: f.day, items: [f.item] });
  }
  return { days, total: found.length };
}
