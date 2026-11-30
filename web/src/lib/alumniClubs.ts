import type { Org } from "./campusOrgs";

export type ClubRef = { id: string; name: string; mine: boolean };

/** For each person, the active clubs and circles they are in, as a member or an officer. Yours come first, then by name. */
export function clubsByPerson(orgs: Pick<Org, "id" | "name" | "status" | "mine" | "members" | "clubMembers" | "myJoin">[]): Map<string, ClubRef[]> {
  const out = new Map<string, ClubRef[]>();
  for (const o of orgs) {
    if (o.status !== "active") continue;
    const ref = { id: o.id, name: o.name, mine: o.mine || o.myJoin === "member" };
    for (const id of new Set([...o.members.map((m) => m.id), ...o.clubMembers.map((m) => m.id)])) out.set(id, [...(out.get(id) ?? []), ref]);
  }
  for (const list of out.values()) list.sort((a, b) => Number(b.mine) - Number(a.mine) || a.name.localeCompare(b.name));
  return out;
}
