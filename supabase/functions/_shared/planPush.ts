// Who to tell that a plan was just made. Pure, so it can be tested outside the function.
export type NewPlan = { id: string; title: string; group_id: string; created_by: string };
export type PlanJob = { kind: "plan"; item: string; user: string; nudge: "hangouts"; title: string; body: string; url: string };

/** One push for each member of the plan's group, except whoever made it, anyone who has already answered, and anyone blocked either way. */
export function planJobs(
  plans: NewPlan[],
  members: { group_id: string; user_id: string }[],
  answered: { hangout_id: string; user_id: string }[],
  blocks: { blocker_id: string; blocked_id: string }[],
  names: Map<string, string>,
  groups: Map<string, string>,
): PlanJob[] {
  const done = new Set(answered.map((a) => `${a.hangout_id}:${a.user_id}`));
  const blocked = new Set(blocks.flatMap((b) => [`${b.blocker_id}:${b.blocked_id}`, `${b.blocked_id}:${b.blocker_id}`]));
  return plans.flatMap((p) => members
    .filter((m) => m.group_id === p.group_id && m.user_id !== p.created_by && !done.has(`${p.id}:${m.user_id}`) && !blocked.has(`${p.created_by}:${m.user_id}`))
    .map((m) => ({
      kind: "plan" as const, item: p.id, user: m.user_id, nudge: "hangouts" as const,
      title: `${names.get(p.created_by) || "Someone"} planned ${p.title}`,
      body: [groups.get(p.group_id), "Are you in?"].filter(Boolean).join(" · "),
      url: `/app/chats?tab=groups&group=${p.group_id}`,
    })));
}
