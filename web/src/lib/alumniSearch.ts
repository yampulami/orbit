import type { Alum } from "./alumni";
import type { ClubRef } from "./alumniClubs";

/** The words that mean "show me graduates". */
const KEYWORD = /\b(alumni|alumnus|alumna|alumnae|alums?|graduates?|grads?|graduated)\b/g;
const CLASS_OF = /\bclass of\s*['’]?(\d{4}|\d{2})\b/;
/** Little words people add around the rest: "alumni at JP Morgan", "graduates in nursing". */
const FILLER = new Set(["at", "in", "from", "who", "the", "of", "and", "working", "works"]);

export type AlumniQuery = { terms: string; year?: number };

const tidy = (s: string) => s.split(/\s+/).filter((w) => w && !FILLER.has(w)).join(" ");

/** What an alumni search is asking for, or null if the words are not about graduates. With `force` (the Alumni button is on) any words count. */
export function parseAlumniQuery(q: string, force = false): AlumniQuery | null {
  let text = q.toLowerCase().trim();
  let year: number | undefined;
  const cls = text.match(CLASS_OF);
  if (cls) { year = cls[1].length === 2 ? 2000 + Number(cls[1]) : Number(cls[1]); text = text.replace(CLASS_OF, " "); }
  const said = new RegExp(KEYWORD.source).test(text);
  if (!force && !said && year === undefined) return null;
  return { terms: tidy(text.replace(KEYWORD, " ")), ...(year === undefined ? {} : { year }) };
}

/** Graduates matching the rest of the words. The whole phrase can match one thing (a company, a club), or each word can match something.
 *  People who share a club with you come first, then newer classes. */
export function findAlumni(list: Alum[], query: AlumniQuery, byPerson: Map<string, ClubRef[]>): Alum[] {
  const words = query.terms.split(" ").filter(Boolean);
  const shared = (a: Alum) => (byPerson.get(a.id) ?? []).filter((c) => c.mine).length;
  return list
    .filter((a) => {
      if (query.year !== undefined && a.gradYear !== query.year) return false;
      if (!words.length) return true;
      const hay = [a.name, a.company, a.jobTitle, a.industry, a.field, String(a.gradYear), ...(byPerson.get(a.id) ?? []).map((c) => c.name)].map((x) => x.toLowerCase());
      return hay.some((h) => h.includes(query.terms)) || words.every((w) => hay.some((h) => h.includes(w)));
    })
    .sort((a, b) => shared(b) - shared(a) || b.gradYear - a.gradYear || a.name.localeCompare(b.name));
}

/** The second line of a result: what they do, their class, and the club you share. */
export function alumniLine(a: Alum, clubs: ClubRef[]): string {
  const work = [a.jobTitle, a.company].filter(Boolean).join(" at ") || a.field;
  const mine = clubs.find((c) => c.mine);
  return [work, `Class of ${a.gradYear}`, mine ? `You share ${mine.name}` : ""].filter(Boolean).join(" · ");
}
