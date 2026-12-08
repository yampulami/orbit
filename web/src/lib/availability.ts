import { useSyncExternalStore } from "react";
import { supabase } from "./supabase";
import { blocksFromClasses, type Block, type Person } from "./freeTime";
import type { ClassSlot } from "./classes";

/** Whether the student lets friends see when they are busy, and what friends have shared. Needs the database; without it nothing is shared. */
export type Audience = { audience: "friends" | "selected"; allowed: string[]; housemates: boolean; clubCounts: boolean };
const DEFAULT_AUDIENCE: Audience = { audience: "friends", allowed: [], housemates: true, clubCounts: false };
type State = { ready: boolean; on: boolean; missing: boolean; who: Audience };
let state: State = { ready: false, on: false, missing: false, who: DEFAULT_AUDIENCE };
const subs = new Set<() => void>();
function set(next: State) { state = next; subs.forEach((f) => f()); }
export const useSharing = () => useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => state);

let who: string | null = null;
export function bindSharing(userId: string) {
  if (!supabase || who === userId) return;
  who = userId;
  void (async () => {
    const { data, error } = await supabase!.from("availability_sharing").select("enabled").eq("user_id", userId).maybeSingle();
    // Before the database has the table, sharing is simply unavailable.
    if (error) { set({ ready: true, on: false, missing: true, who: DEFAULT_AUDIENCE }); return; }
    const on = !!(data as { enabled: boolean } | null)?.enabled;
    // The audience settings arrive with a later migration; without it everything stays "all friends".
    let who = DEFAULT_AUDIENCE;
    const a = await supabase!.rpc("my_free_time_audience");
    const row = (a.data as { audience: string; housemates: boolean; club_counts: boolean; allowed: string[] }[] | null)?.[0];
    if (!a.error && row) who = { audience: row.audience === "selected" ? "selected" : "friends", allowed: row.allowed ?? [], housemates: row.housemates, clubCounts: row.club_counts };
    set({ ready: true, on, missing: false, who });
  })();
}
export function unbindSharing() { who = null; set({ ready: false, on: false, missing: false, who: DEFAULT_AUDIENCE }); }

/** The same question asked from several places at once (the feed strip, a group chat, the assistant) is sent once and the answer is shared for a short while. */
const asked = new Map<string, { at: number; value: Promise<unknown> }>();
function once<T>(key: string, ttl: number, run: () => Promise<T>): Promise<T> {
  const hit = asked.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value as Promise<T>;
  const value = run().catch((e) => { asked.delete(key); throw e; });
  asked.set(key, { at: Date.now(), value });
  return value;
}
/** Forget what was remembered, because something changed (sharing turned on or off, who may see it, the classes). */
const onForget = new Set<() => void>();
export const whenForgotten = (f: () => void) => { onForget.add(f); };
export const forgetAvailability = () => { asked.clear(); onForget.forEach((f) => f()); };

const toRows = (blocks: Block[]) => blocks.map((b) => ({ d: b.d, s: b.s, e: b.e }));

const MISSING = /function|does not exist|schema cache/i;

/** Send the student's own busy times to the database, with no names: weekly blocks from classes, and dated ones for plans, events, meetups and reminders. Only does anything while sharing is on. */
export async function pushBusy(classes: ClassSlot[], dated: { start: Date; end: Date }[] = []): Promise<string | null> {
  if (!supabase || !state.on) return null;
  const { error } = await supabase.rpc("set_busy_blocks", { blocks: toRows(blocksFromClasses(classes)) });
  const d = await supabase.rpc("set_busy_dates", { items: dated.slice(0, 200).map((x) => ({ s: x.start.toISOString(), e: x.end.toISOString() })) });
  forgetAvailability();
  // Before the database has dated busy times, friends keep seeing the classes.
  return error ? error.message : d.error && !MISSING.test(d.error.message) ? d.error.message : null;
}

export const availabilityActions = {
  async setSharing(on: boolean, classes: ClassSlot[], dated: { start: Date; end: Date }[] = []): Promise<string | null> {
    if (!supabase) return "Sharing needs an account.";
    const { error } = await supabase.rpc("set_free_time_sharing", { on_: on });
    forgetAvailability();
    if (error) return error.message;
    set({ ...state, on, missing: false, ...(on ? {} : { who: DEFAULT_AUDIENCE }) });
    if (on) return pushBusy(classes, dated);
    return null;
  },
  /** Who may see your free time: all friends or chosen ones, housemates, and whether clubs may count you (numbers only). */
  async setAudience(next: Audience): Promise<string | null> {
    if (!supabase || !state.on) return "Turn on sharing first.";
    const before = state.who;
    set({ ...state, who: next });
    const { error } = await supabase.rpc("set_free_time_audience", { aud: next.audience, allowed: next.allowed, housemates_: next.housemates, club_: next.clubCounts });
    forgetAvailability();
    if (error) { set({ ...state, who: before }); return /function|does not exist|schema cache/i.test(error.message) ? "These settings are not available yet." : error.message; }
    return null;
  },
};

/** The members of a group or household, with names, so their free time can be looked up (only people who share it with you will have any). */
export function loadGroupPeople(groupId: string, me: string): Promise<{ id: string; name: string }[]> {
  return once(`group:${groupId}:${me}`, 120_000, () => fetchGroupPeople(groupId, me));
}
async function fetchGroupPeople(groupId: string, me: string): Promise<{ id: string; name: string }[]> {
  if (!supabase) return [];
  const m = await supabase.from("campus_group_memberships").select("user_id").eq("group_id", groupId);
  const ids = ((m.data ?? []) as { user_id: string }[]).map((r) => r.user_id).filter((id) => id !== me);
  if (ids.length === 0) return [];
  const p = await supabase.from("student_profiles").select("user_id,display_name").in("user_id", ids);
  const names = new Map(((p.data ?? []) as { user_id: string; display_name: string }[]).map((r) => [r.user_id, r.display_name]));
  return ids.map((id) => ({ id, name: names.get(id) ?? "Student" }));
}

/** How many of a club's members are free in each half hour of each weekday, as numbers only. Empty until at least 5 members have agreed to be counted. Officers only. */
export type ClubCount = { weekday: number; slot: number; free: number; total: number };
export async function clubFreeCounts(orgId: string): Promise<{ counts: ClubCount[]; agreed: number; error?: string }> {
  if (!supabase) return { counts: [], agreed: 0 };
  const [c, n] = await Promise.all([supabase.rpc("club_free_counts", { org: orgId }), supabase.rpc("club_sharing_count", { org: orgId })]);
  if (c.error) return { counts: [], agreed: 0, error: /function|does not exist|schema cache/i.test(c.error.message) ? "Not available yet." : c.error.message };
  return { counts: ((c.data ?? []) as ClubCount[]), agreed: Number(n.data ?? 0) };
}

/** The friends who are sharing, with their busy blocks, and the ones who are not. */
export function loadFriendFree(friends: { id: string; name: string }[]): Promise<{ sharing: Person[]; notSharing: string[] }> {
  const key = "free:" + friends.map((f) => f.id).sort().join(",");
  return once(key, 60_000, () => fetchFriendFree(friends));
}
async function fetchFriendFree(friends: { id: string; name: string }[]): Promise<{ sharing: Person[]; notSharing: string[] }> {
  if (!supabase || friends.length === 0) return { sharing: [], notSharing: friends.map((f) => f.name) };
  const ids = friends.map((f) => f.id);
  const s = await supabase.rpc("free_time_sharers", { ids });
  if (s.error) return { sharing: [], notSharing: friends.map((f) => f.name) };
  const sharers = new Set((s.data as string[] | null) ?? []);
  let rows: { user_id: string; weekday: number; start_min: number; end_min: number }[] = [];
  if (sharers.size) {
    // Friends read through friend_busy_blocks (it re-checks each person and limits how often you may ask). Before that function exists, read the table as before.
    const via = await supabase.rpc("friend_busy_blocks", { ids: [...sharers] });
    if (!via.error) rows = (via.data ?? []) as typeof rows;
    else if (/function|does not exist|schema cache/i.test(via.error.message)) {
      const b = await supabase.from("busy_blocks").select("user_id,weekday,start_min,end_min").in("user_id", [...sharers]).limit(2000);
      rows = (b.data ?? []) as typeof rows;
    } else return { sharing: [], notSharing: friends.map((f) => f.name) }; // too many lookups, or a hiccup: show nobody rather than something wrong
  }
  // Their dated busy times (plans, events and so on). Without that function yet, only classes are known.
  let dates: { user_id: string; starts_at: string; ends_at: string }[] = [];
  if (sharers.size) {
    const d = await supabase.rpc("friend_busy_dates", { ids: [...sharers] });
    if (!d.error) dates = (d.data ?? []) as typeof dates;
    else if (!MISSING.test(d.error.message)) return { sharing: [], notSharing: friends.map((f) => f.name) };
  }
  return {
    sharing: friends.filter((f) => sharers.has(f.id)).map((f) => ({
      id: f.id, name: f.name,
      blocks: rows.filter((r) => r.user_id === f.id).map((r) => ({ d: r.weekday, s: r.start_min, e: r.end_min })),
      dated: dates.filter((r) => r.user_id === f.id).map((r) => ({ start: new Date(r.starts_at), end: new Date(r.ends_at) })),
    })),
    notSharing: friends.filter((f) => !sharers.has(f.id)).map((f) => f.name),
  };
}
