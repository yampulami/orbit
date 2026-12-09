import { YOU, type Group, type Hangout } from "./hangTypes";
import type { Poll } from "./timePolls";

/** Something still open: a plan or a vote on a time. `waiting` is who has not answered, for the ones you made. */
export type Pending = { at: string; waiting: string[] } & ({ hangout: Hangout; poll?: undefined } | { poll: Poll; hangout?: undefined });

/** Everything not settled yet, soonest first: what is waiting on you, and what you made that is waiting on others. */
export function pendingPlans(hangouts: Hangout[], groups: Group[], polls: Poll[], now: number): { yours: Pending[]; others: Pending[] } {
  const yours: Pending[] = [], others: Pending[] = [];
  const quiet = (groupId: string | undefined, answered: Record<string, unknown>) => (groups.find((g) => g.id === groupId)?.members ?? []).filter((m) => m !== YOU && !(m in answered));
  for (const h of hangouts) {
    const seen = h.visibility === "campus" || groups.some((g) => g.id === h.groupId);
    if (h.canceled || !seen) continue;
    const t = new Date(h.when).getTime();
    // A plan that began a little while ago can still be answered.
    if (!h.rsvps[YOU] && t > now - 3 * 3600000) yours.push({ hangout: h, at: h.when, waiting: [] });
    else if (h.by === YOU && t > now) {
      const waiting = quiet(h.groupId, h.rsvps);
      if (waiting.length) others.push({ hangout: h, at: h.when, waiting });
    }
  }
  for (const p of polls) {
    const next = p.options.find((o) => new Date(o).getTime() > now);
    if (!next || !groups.some((g) => g.id === p.groupId)) continue;
    // Yours stays here until you lock a time in, even when everyone has voted.
    if (p.mine) others.push({ poll: p, at: next, waiting: quiet(p.groupId, p.votes) });
    else if (!(YOU in p.votes)) yours.push({ poll: p, at: next, waiting: [] });
  }
  const soonest = (a: Pending, b: Pending) => new Date(a.at).getTime() - new Date(b.at).getTime();
  return { yours: yours.sort(soonest), others: others.sort(soonest) };
}
