import { YOU, type Group } from "./hangTypes";

/** The group that already holds exactly you and these friends, so a new plan goes into its chat instead of making another one. With more than one, the
 *  one talked in most recently. Members are matched by profile id; without a database there are only names. */
export function findGroupFor(groups: Group[], friends: { id: string; name: string }[]): Group | undefined {
  if (!friends.length) return undefined;
  const same = groups.filter((g) => {
    const others = g.members.filter((m) => m !== YOU).map((m) => g.ids?.[m] ?? m);
    return others.length === friends.length && friends.every((f) => others.includes(f.id) || others.includes(f.name));
  });
  const last = (g: Group) => g.messages[g.messages.length - 1]?.at ?? "";
  return same.sort((a, b) => last(b).localeCompare(last(a)))[0];
}

/** A new group is named after the people in it, since later plans of any kind go into the same chat: "Cam, Siddant and Yami". */
export function groupNameFor(friends: { name: string }[], myName?: string): string {
  const first = (n: string) => n.trim().split(/\s+/)[0];
  const names = [...friends.map((f) => first(f.name)), ...(myName?.trim() ? [first(myName)] : [])];
  const text = names.length > 4 ? `${names.slice(0, 3).join(", ")} +${names.length - 3}` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] ?? "Hangout";
  return text.slice(0, 60);
}
