import { useSyncExternalStore } from "react";
import { supabase } from "./supabase";
import { loadNames, watchTables } from "./people";
import { hangActions } from "./hangouts";

/** Voting on times: a few times offered to a group, members tick the ones they can make, and the person who asked locks one in. */
export type Poll = {
  id: string; groupId: string; title: string; place: string; minutes: number; options: string[];
  /** You asked, so you can lock it in or withdraw it. */
  mine: boolean;
  /** Name to the options (counted from 0) they can make. You are "You". */
  votes: Record<string, number[]>;
};

/** How many can make each time, and which is ahead (the earliest listed wins a tie). `leader` is -1 until somebody has ticked one. */
export function tally(poll: Pick<Poll, "options" | "votes">): { counts: number[]; leader: number } {
  const counts = poll.options.map((_, i) => Object.values(poll.votes).filter((p) => p.includes(i)).length);
  const top = Math.max(0, ...counts);
  return { counts, leader: top === 0 ? -1 : counts.indexOf(top) };
}

const live = !!supabase;
const DEMO_KEY = "orbit-demo-time-polls";
/** `available` is false until the database has the voting tables, and the screens then leave voting out. */
type State = { polls: Poll[]; available: boolean };
const readDemo = (): Poll[] => { try { return JSON.parse(localStorage.getItem(DEMO_KEY) ?? "[]") as Poll[]; } catch { return []; } };
let state: State = live ? { polls: [], available: false } : { polls: readDemo(), available: true };
let who: string | null = null;
let stop: (() => void) | null = null;
const subs = new Set<() => void>();
function set(next: State) {
  state = next;
  if (!live) { try { localStorage.setItem(DEMO_KEY, JSON.stringify(state.polls)); } catch { /* ignore */ } }
  subs.forEach((f) => f());
}
export const useTimePolls = () => useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => state);

type Row = { id: string; group_id: string; created_by: string; title: string; place_name: string; duration_minutes: number; options: string[] };

async function reload() {
  const me = who;
  if (!me) return;
  try {
    const p = await supabase!.from("campus_time_polls").select("id,group_id,created_by,title,place_name,duration_minutes,options").is("closed_at", null).order("created_at", { ascending: true }).limit(50);
    if (who !== me) return;
    if (p.error) { set({ polls: [], available: false }); return; }
    const rows = (p.data ?? []) as Row[];
    const v = rows.length ? await supabase!.from("campus_time_poll_votes").select("poll_id,user_id,picks").in("poll_id", rows.map((r) => r.id)) : { data: [] };
    const votes = (v.data ?? []) as { poll_id: string; user_id: string; picks: number[] }[];
    const names = await loadNames([...new Set(votes.map((x) => x.user_id))]).catch(() => ({} as Record<string, string>));
    if (who !== me) return;
    set({
      available: true,
      polls: rows.map((r) => ({
        id: r.id, groupId: r.group_id, title: r.title, place: r.place_name, minutes: r.duration_minutes, options: r.options, mine: r.created_by === me,
        votes: Object.fromEntries(votes.filter((x) => x.poll_id === r.id).map((x) => [x.user_id === me ? "You" : names[x.user_id] ?? "Student", x.picks])),
      })),
    });
  } catch { /* keep what is on screen */ }
}

export function bindTimePolls(userId: string) {
  if (!live || who === userId) return;
  unbindTimePolls();
  who = userId;
  void reload();
  stop = watchTables("orbit-time-polls", ["campus_time_polls", "campus_time_poll_votes"], () => void reload());
}
export function unbindTimePolls() {
  if (!live) return;
  stop?.(); stop = null; who = null;
  set({ polls: [], available: false });
}

export const pollActions = {
  /** Offer the times to a group. Resolves to what went wrong, or null. The asker starts out able to make all of them. */
  async ask(groupId: string, d: { title: string; place: string; minutes: number; options: Date[] }): Promise<string | null> {
    if (d.options.length < 2 || d.options.length > 3) return "Pick two or three times.";
    const id = crypto.randomUUID();
    const options = [...d.options].sort((a, b) => a.getTime() - b.getTime()).map((x) => x.toISOString());
    const all = options.map((_, i) => i);
    if (!live) { set({ ...state, polls: [...state.polls, { id, groupId, title: d.title, place: d.place, minutes: d.minutes, options, mine: true, votes: { You: all } }] }); return null; }
    if (!who) return "Sign in first.";
    const made = await supabase!.from("campus_time_polls").insert({ id, group_id: groupId, created_by: who, title: d.title, place_name: d.place, duration_minutes: d.minutes, options });
    if (made.error) return made.error.message;
    const mine = await supabase!.from("campus_time_poll_votes").insert({ poll_id: id, user_id: who, picks: all });
    await reload();
    return mine.error ? mine.error.message : null;
  },
  async vote(pollId: string, picks: number[]): Promise<string | null> {
    set({ ...state, polls: state.polls.map((p) => (p.id === pollId ? { ...p, votes: { ...p.votes, You: picks } } : p)) });
    if (!live || !who) return null;
    const { error } = await supabase!.from("campus_time_poll_votes").upsert({ poll_id: pollId, user_id: who, picks, updated_at: new Date().toISOString() });
    if (error) void reload();
    return error ? error.message : null;
  },
  /** Make the chosen time a real plan and close the vote. */
  async lock(pollId: string, choice: number): Promise<string | null> {
    const poll = state.polls.find((p) => p.id === pollId);
    if (!poll) return "That vote is already closed.";
    if (!live) {
      hangActions.createHangout(poll.groupId, { title: poll.title, place: poll.place, when: poll.options[choice], len: poll.minutes });
      set({ ...state, polls: state.polls.filter((p) => p.id !== pollId) });
      return null;
    }
    const { error } = await supabase!.rpc("close_time_poll", { poll: pollId, choice });
    if (error) return error.message;
    await reload();
    return null;
  },
  async withdraw(pollId: string): Promise<string | null> {
    set({ ...state, polls: state.polls.filter((p) => p.id !== pollId) });
    if (!live) return null;
    const { error } = await supabase!.from("campus_time_polls").delete().eq("id", pollId);
    if (error) void reload();
    return error ? error.message : null;
  },
};
