import { groupReady, hangActions, hangLive, hangName, hangSnapshot } from "./hangouts";
import { friendActions } from "./friends";
import { findGroupFor, groupNameFor } from "./sameGroup";
import { dmActions } from "./dms";

type Friend = { id: string; name: string };
type Plan = { title: string; place: string; when: string; len?: number };
type Opts = {
  name: string;
  friends: Friend[];
  hangout?: Plan;
  /** Said in the invite when there is no plan yet. */
  about?: string;
};

/** Message each of these friends the link that lets them into a group. Resolves to the names it reached. */
async function sendLinks(id: string, friends: Friend[], opts: Opts): Promise<string[]> {
  const code = hangSnapshot().groups.find((g) => g.id === id)?.code;
  if (!code) return [];
  const link = `${window.location.origin}/join/${code}`;
  const when = opts.hangout ? ` for ${new Date(opts.hangout.when).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}` : opts.about ? ` ${opts.about}` : "";
  const sent: string[] = [];
  for (const f of friends) {
    const t = await dmActions.start(f.id);
    if (!t) continue;
    dmActions.send(t, `Join "${opts.name}" on Orbit${when}: ${link}`);
    sent.push(f.name);
  }
  return sent;
}

/** A plan made from Find a time. It goes into the group that already has exactly these friends; if there is none, one is made and they are added to it
 *  straight away (they are told, and can leave). Anyone who could not be added gets the link instead. */
export async function planWithFriends(asked: Omit<Opts, "name">): Promise<{ id: string; name: string; reused: boolean; error?: string; invited: string[]; hangoutId?: string }> {
  const opts: Opts = { ...asked, name: groupNameFor(asked.friends, hangName()) };
  const had = findGroupFor(hangSnapshot().groups, opts.friends);
  if (had) return { id: had.id, name: had.name, reused: true, invited: [], hangoutId: opts.hangout ? hangActions.createHangout(had.id, opts.hangout) : undefined };
  const id = hangActions.createGroup(opts.name, opts.friends.map((f) => f.name));
  const made = { id, name: opts.name, reused: false };
  if (!(await groupReady(id))) return { ...made, error: "The group did not finish being made. Try again in a moment.", invited: [] };
  const missed: Friend[] = [];
  if (hangLive) for (const f of opts.friends) if (await friendActions.addToGroup(id, f.id)) missed.push(f);
  const hangoutId = opts.hangout ? hangActions.createHangout(id, opts.hangout) : undefined;
  return { ...made, hangoutId, invited: await sendLinks(id, missed, opts) };
}

/** Make a group and bring friends into it. With a database a group is private: friends get in with an invite link, so each one is sent a message with it.
 *  Without a database they are simply added. Waits for the group to exist before planning anything in it. Resolves to a message if something went wrong. */
export async function makeGroupAndInvite(opts: Opts): Promise<{ id: string; error?: string; invited: string[] }> {
  const id = hangActions.createGroup(opts.name, opts.friends.map((f) => f.name));
  if (!(await groupReady(id))) return { id, error: "The group did not finish being made. Try again in a moment.", invited: [] };
  if (opts.hangout) hangActions.createHangout(id, opts.hangout);
  return { id, invited: await sendLinks(id, opts.friends, opts) };
}
