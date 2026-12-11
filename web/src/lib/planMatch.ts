import { busySpans, type Person } from "./freeTime";

/**
 * Find a time, the matching rules. Pure: no clock, no database.
 * Unknown is never counted as free. Hard constraints decide what is eligible; the score only orders what is left.
 * All times are the viewer's local time, as half-open stretches [start, end).
 */

/** known: we have their schedule. unknown: they share, but have added nothing. hidden: they do not share it with you. */
export type Knowledge = "known" | "unknown" | "hidden";
export type Participant = { id: string; name: string; state: Knowledge; required: boolean; person?: Person };

export type Query = {
  /** First day to look at (0 is today) and how many days. */
  fromDay: number; days: number;
  /** Minutes. */
  duration: number;
  /** Earliest start and latest end, in minutes after midnight. */
  earliest: number; latest: number;
  /** Space kept around every busy stretch. */
  buffer?: number;
  skipDays?: number[];
  max?: number;
};

export type Candidate = {
  id: string;
  /** The start that scores best in this open stretch, and its end. */
  start: Date; end: Date;
  /** Every start in the same stretch that works, 15 minutes apart. */
  starts: Date[];
  free: string[]; busy: string[]; unknown: string[];
  /** "full": everyone required is known to be free. "confirm": someone required has to be asked. */
  bucket: "full" | "confirm";
  score: number;
  reasons: string[];
};

export const STEP = 15;
type Span = [number, number];

/** What we know about a friend from what they shared. An empty schedule is not an open one. */
export function knowledgeOf(p: Person | undefined): Knowledge {
  if (!p) return "hidden";
  return p.blocks.length > 0 || (p.dated?.length ?? 0) > 0 ? "known" : "unknown";
}

export function mergeSpans(spans: Span[]): Span[] {
  const sorted = spans.filter(([s, e]) => e > s).sort((a, b) => a[0] - b[0]);
  const out: Span[] = [];
  for (const [s, e] of sorted) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

/** The parts of [from, to) not covered by `busy`. */
export function openSpans(busy: Span[], from: number, to: number): Span[] {
  const out: Span[] = [];
  let at = from;
  for (const [s, e] of mergeSpans(busy)) {
    if (e <= at) continue;
    if (s >= to) break;
    if (s > at) out.push([at, s]);
    at = Math.max(at, e);
  }
  if (at < to) out.push([at, to]);
  return out;
}

export function intersect(a: Span[], b: Span[]): Span[] {
  const out: Span[] = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    const s = Math.max(a[i][0], b[j][0]), e = Math.min(a[i][1], b[j][1]);
    if (e > s) out.push([s, e]);
    if (a[i][1] < b[j][1]) i++; else j++;
  }
  return out;
}

export const dayAt = (now: Date, offset: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
const at = (day: Date, minute: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minute);

const busyWithBuffer = (p: Person, day: Date, buffer: number): Span[] => busySpans(p, day).map(([s, e]): Span => [s - buffer, e + buffer]);

/** Whether a known person has nothing on for [start, start + duration). */
export function isFree(p: Person, start: Date, duration: number, buffer = 0): boolean {
  const m = start.getHours() * 60 + start.getMinutes();
  return !busyWithBuffer(p, start, buffer).some(([s, e]) => m < e && m + duration > s);
}

/** 1 at lunch and dinner, high in the day, low early and late. */
function preference(start: number, end: number): number {
  if ((start >= 690 && start <= 780) || (start >= 1020 && start <= 1140)) return 1;
  if (start >= 600 && end <= 1200) return 0.8;
  if (start < 540 || end > 1260) return 0.2;
  return 0.5;
}

/** 35 optional attendance, 20 slack, 20 preference, 10 transition, 10 data quality, 5 sooner. */
export const scoreOf = (f: { attendance: number; slack: number; preference: number; transition: number; quality: number; sooner: number }) =>
  35 * f.attendance + 20 * f.slack + 20 * f.preference + 10 * f.transition + 10 * f.quality + 5 * f.sooner;

/** Ranked open windows. One result per continuous stretch, so an open afternoon is one answer. */
export function match(who: Participant[], now: Date, q: Query): Candidate[] {
  const { fromDay, days, duration, earliest, latest, buffer = 0, skipDays = [], max = 6 } = q;
  if (who.length === 0 || duration < STEP) return [];
  const known = who.filter((w) => w.state === "known" && w.person);
  const needed = known.filter((w) => w.required);
  const optional = who.filter((w) => !w.required);
  const unsure = who.filter((w) => w.state !== "known");
  const bucket: Candidate["bucket"] = unsure.some((w) => w.required) ? "confirm" : "full";
  const quality = known.length / who.length;
  const out: Candidate[] = [];

  for (let i = fromDay; i < fromDay + days; i++) {
    const day = dayAt(now, i);
    if (skipDays.includes(day.getDay())) continue;
    const nowMin = i === 0 ? now.getHours() * 60 + now.getMinutes() + 5 : 0;
    const from = Math.ceil(Math.max(earliest, nowMin) / STEP) * STEP;
    if (from + duration > latest) continue;
    let common: Span[] = [[from, latest]];
    for (const w of needed) common = intersect(common, openSpans(busyWithBuffer(w.person!, day, buffer), from, latest));

    for (const [s, e] of common) {
      const options: { t: number; score: number; free: string[]; gap: number }[] = [];
      for (let t = Math.ceil(s / STEP) * STEP; t + duration <= e; t += STEP) {
        const free = known.filter((w) => isFree(w.person!, at(day, t), duration, buffer)).map((w) => w.id);
        // The tightest gap to anyone's next or last commitment.
        let gap = 60;
        for (const w of known) for (const [bs, be] of busySpans(w.person!, day)) {
          if (be <= t) gap = Math.min(gap, t - be - buffer);
          if (bs >= t + duration) gap = Math.min(gap, bs - t - duration - buffer);
        }
        const score = scoreOf({
          attendance: optional.length ? optional.filter((w) => free.includes(w.id)).length / optional.length : 1,
          slack: Math.min(Math.max(0, e - t - duration) / 60, 1),
          preference: preference(t, t + duration),
          transition: Math.max(0, Math.min(gap, 30)) / 30,
          quality,
          sooner: 1 - (i - fromDay) / Math.max(1, days),
        });
        options.push({ t, score, free, gap });
      }
      if (options.length === 0) continue;
      const best = options.reduce((a, b) => (b.score > a.score ? b : a));
      const busy = known.filter((w) => !best.free.includes(w.id)).map((w) => w.id);
      const reasons: string[] = [];
      reasons.push(unsure.length === 0 && busy.length === 0 ? (who.length === 1 ? "Nothing else is on" : "Everyone is free") : `${best.free.length} of ${who.length} known free`);
      if (preference(best.t, best.t + duration) === 1) reasons.push(best.t < 900 ? "Lunchtime" : "Around dinner");
      if (best.gap < 15) reasons.push("Tight turnaround");
      if (e - s >= duration + 60) reasons.push("Room to run over");
      out.push({
        id: `${day.toDateString()}-${s}`,
        start: at(day, best.t), end: at(day, best.t + duration),
        starts: options.map((o) => at(day, o.t)),
        free: best.free, busy, unknown: unsure.map((w) => w.id),
        bucket, score: Math.round(best.score * 10) / 10, reasons,
      });
    }
  }

  out.sort((a, b) => (a.bucket === b.bucket ? 0 : a.bucket === "full" ? -1 : 1) || b.score - a.score || a.start.getTime() - b.start.getTime() || a.id.localeCompare(b.id));
  return out.slice(0, max);
}

export type Row = { id: string; name: string; state: Knowledge; free: Span[] };

/** One day as rows of open time, plus the stretches every known person shares. */
export function timeline(who: Participant[], day: Date, from: number, to: number): { rows: Row[]; everyone: Span[] } {
  const rows = who.map((w): Row => ({ id: w.id, name: w.name, state: w.state, free: w.state === "known" && w.person ? openSpans(busySpans(w.person, day), from, to) : [] }));
  const known = rows.filter((r) => r.state === "known");
  const everyone = known.length ? known.reduce<Span[]>((a, r) => intersect(a, r.free), [[from, to]]) : [];
  return { rows, everyone };
}

export const HEAT_HOURS = [9 * 60, 12 * 60, 15 * 60, 18 * 60];

/** For the next seven days: how many known people are free for `duration` from each time. Counts only. */
export function weekCounts(who: Participant[], now: Date, duration: number): { day: Date; counts: number[] }[] {
  const known = who.filter((w) => w.state === "known" && w.person);
  return Array.from({ length: 7 }, (_, i) => {
    const day = dayAt(now, i);
    return { day, counts: HEAT_HOURS.map((m) => known.filter((w) => isFree(w.person!, at(day, m), duration)).length) };
  });
}

/** How many of the next `weeks` weekly repeats of this time work for everyone required and known. */
export function repeats(who: Participant[], start: Date, duration: number, weeks = 4): number {
  const needed = who.filter((w) => w.required && w.state === "known" && w.person);
  let ok = 0;
  for (let i = 0; i < weeks; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7 * i, start.getHours(), start.getMinutes());
    if (needed.every((w) => isFree(w.person!, d, duration))) ok++;
  }
  return ok;
}
