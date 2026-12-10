import type { CampusEvent } from "./campusEvents";
import { toMinutes, type ClassSlot } from "./classes";

const HOUR = 3600000;
const endOf = (e: Pick<CampusEvent, "startsAt" | "endsAt">) => (e.endsAt ? new Date(e.endsAt).getTime() : new Date(e.startsAt).getTime() + HOUR);

/** What an event clashes with: another event you said yes to, or a class on that weekday. Null when it is clear. */
export function conflictOf(e: CampusEvent, all: CampusEvent[], classes: ClassSlot[]): string | null {
  if (e.canceled) return null;
  const s = new Date(e.startsAt).getTime(), f = endOf(e);
  const other = all.find((o) => o.id !== e.id && !o.canceled && (o.mine === "going" || o.mineHost) && new Date(o.startsAt).getTime() < f && endOf(o) > s);
  if (other) return `Overlaps ${other.title}`;
  const d = new Date(e.startsAt);
  const a = d.getHours() * 60 + d.getMinutes();
  const b = a + Math.max(15, Math.round((f - s) / 60000));
  const c = classes.find((k) => k.days.includes(d.getDay()) && toMinutes(k.start) < b && toMinutes(k.end) > a);
  return c ? `Overlaps your class ${c.name}` : null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const stamp = (t: number) => { const d = new Date(t); return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`; };
const esc = (t: string) => t.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (m) => "\\" + m);

/** A calendar file for one event, for Apple, Google or Outlook calendars. */
export function eventIcs(e: CampusEvent): string {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Orbit//Campus//EN", "BEGIN:VEVENT", `UID:${e.id}@orbitcampus.org`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(new Date(e.startsAt).getTime())}`, `DTEND:${stamp(endOf(e))}`,
    `SUMMARY:${esc(e.title)}`, ...(e.place ? [`LOCATION:${esc(e.place)}`] : []), ...(e.description ? [`DESCRIPTION:${esc(e.description)}`] : []), "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}
export function downloadIcs(e: CampusEvent) {
  const url = URL.createObjectURL(new Blob([eventIcs(e)], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url; a.download = `${e.title.replace(/[^\w]+/g, "-").slice(0, 40) || "event"}.ics`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
/** "music tomorrow", "workshop this week", "tonight": the time words become a range, the rest are matched against the event. */
export function searchEvents(q: string, now: Date): ((e: CampusEvent) => boolean) | null {
  const text = q.trim().toLowerCase();
  if (!text) return null;
  let range: [number, number] | null = null;
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const words = text.split(/\s+/).filter(Boolean);
  const rest: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i], pair = `${w} ${words[i + 1] ?? ""}`;
    if (pair === "this week") { range = [now.getTime(), day0 + 7 * 24 * HOUR]; i++; }
    else if (w === "today") range = [day0, day0 + 24 * HOUR];
    else if (w === "tonight") range = [day0 + 17 * HOUR, day0 + 24 * HOUR];
    else if (w === "tomorrow") range = [day0 + 24 * HOUR, day0 + 48 * HOUR];
    else if (w === "weekend") { const to = (6 - now.getDay() + 7) % 7; range = [day0 + to * 24 * HOUR, day0 + (to + 2) * 24 * HOUR]; }
    else if (DAYS.includes(w)) { const to = (DAYS.indexOf(w) - now.getDay() + 7) % 7; range = [day0 + to * 24 * HOUR, day0 + (to + 1) * 24 * HOUR]; }
    else if (!["on", "in", "at", "events", "event", "for", "the", "a"].includes(w)) rest.push(w);
  }
  return (e) => {
    const t = new Date(e.startsAt).getTime();
    if (range && !(t >= range[0] && t < range[1])) return false;
    const hay = `${e.title} ${e.description} ${e.host} ${e.place}`.toLowerCase();
    return rest.every((w) => hay.includes(w));
  };
}

/** Does this event touch one of the student's interests? Used for the For you filter. */
export const matchesInterests = (e: CampusEvent, interests: string[]) => {
  const hay = `${e.title} ${e.description} ${e.host}`.toLowerCase();
  return interests.some((i) => i.trim() && hay.includes(i.trim().toLowerCase()));
};

const SOON = 2 * HOUR;
/** Is it about to start, or on right now? */
export const startsSoon = (e: Pick<CampusEvent, "startsAt" | "endsAt">, now = Date.now()) => new Date(e.startsAt).getTime() - now < SOON && endOf(e) > now;
/** A meeting link written into the place or description, for an online event. */
export const meetingLink = (e: Pick<CampusEvent, "place" | "description">) => `${e.place} ${e.description}`.match(/https?:\/\/[^\s)]+/)?.[0] ?? null;

export type Primary = "join" | "going" | "directions" | "manage" | "conflict" | "meeting" | "details";
/** The one action that fits where you are with this event. */
export function primaryFor(e: CampusEvent, conflict: string | null, now = Date.now()): Primary {
  if (e.canceled) return "details";
  if (e.mineHost) return "manage";
  if (meetingLink(e) && startsSoon(e, now)) return "meeting";
  if (e.mine === "going") return e.place && startsSoon(e, now) ? "directions" : "going";
  return conflict ? "conflict" : "join";
}

/** Monday to Sunday of the week that holds this date. */
export function weekOf(d: Date): Date[] {
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i));
}
