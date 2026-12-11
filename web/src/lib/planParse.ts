/** "find an hour to study with Alex and Sam this week" turned into a search the student can check before it runs. Words only: no model, no schedules. */
export type Parsed = {
  ids: string[];
  /** A first name that matches more than one friend, so the student has to choose. */
  unclear: { word: string; ids: string[] }[];
  when?: "today" | "tomorrow" | "week" | "twoweeks";
  duration?: number;
  kind?: "study" | "meal" | "hangout" | "club";
};

export function parsePlan(text: string, friends: { id: string; name: string }[]): Parsed {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9.' ]+/g, " ")} `;
  const ids: string[] = [], unclear: Parsed["unclear"] = [];
  const firsts = new Map<string, { id: string; name: string }[]>();
  for (const f of friends) {
    const first = f.name.toLowerCase().split(" ")[0];
    firsts.set(first, [...(firsts.get(first) ?? []), f]);
  }
  for (const [first, list] of firsts) {
    if (!t.includes(` ${first} `)) continue;
    const full = list.filter((f) => t.includes(` ${f.name.toLowerCase()} `));
    if (full.length) ids.push(...full.map((f) => f.id));
    else if (list.length === 1) ids.push(list[0].id);
    else unclear.push({ word: first, ids: list.map((f) => f.id) });
  }
  const when = /\btomorrow\b/.test(t) ? "tomorrow" : /\b(today|tonight)\b/.test(t) ? "today" : /\b(two weeks|next week|fortnight)\b/.test(t) ? "twoweeks" : /\bweek\b/.test(t) ? "week" : undefined;
  const mins = t.match(/(\d+)\s*(?:min|minutes)\b/), hrs = t.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/);
  const duration = /\bhalf an hour\b/.test(t) ? 30 : mins ? Number(mins[1]) : hrs ? Math.round(Number(hrs[1]) * 60) : /\ban hour\b/.test(t) ? 60 : undefined;
  const kind = /\b(study|homework|exam|revise)\b/.test(t) ? "study" : /\b(lunch|dinner|coffee|food|eat|breakfast|brunch)\b/.test(t) ? "meal" : /\b(club|meeting)\b/.test(t) ? "club" : /\b(hang|hangout|chill)\b/.test(t) ? "hangout" : undefined;
  return { ids, unclear, when, duration: duration && duration >= 15 && duration <= 240 ? duration : undefined, kind };
}
