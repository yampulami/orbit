import { useSyncExternalStore } from "react";
import { supabase } from "./supabase";
import { dbRun, refreshOnReturn } from "./privateDb";
import { staleLimiter, watchTables } from "./people";
import { readCache, writeCache } from "./localCache";
import { haptic } from "./haptics";
import { fetchChange, listenRooms, sendNudge, type Nudge } from "./nudge";
import { syncActive } from "./active";
import { notice } from "./notice";
import { addSent, applyDmChange, buildThreads, loadDms, loadPeople, pairOf, REQUEST_LIMIT, type DmThread, type Person } from "./dmDb";

/** Direct messages with students on your campus. With a database they arrive live; without one (demo mode) the Messages page shows a sample. */
type State = { threads: DmThread[]; people: Person[]; status: "idle" | "loading" | "ready" | "error" };
export const dmLive = !!supabase;

let state: State = { threads: [], people: [], status: "idle" };
const subs = new Set<() => void>();

/** Conversations the student removed from their own list: id to the time of the newest message then. The other person still has it, and it comes back if they write again. */
const HIDDEN = "orbit-dm-hidden-v1:";
let hidden: Record<string, string> = {};
const newest = (t: DmThread) => t.messages.reduce((m, x) => (x.at > m ? x.at : m), "");
const shown = (t: DmThread) => { const h = hidden[t.id]; return !h || newest(t) > h; };
function set(next: State) {
  const threads = next.threads.filter(shown);
  state = threads.length === next.threads.length ? next : { ...next, threads };
  next = state;
  if (who && next.status === "ready") writeCache("dms", who, next.threads);
  subs.forEach((f) => f());
}

let who: string | null = null;
let stop: (() => void) | null = null;
let stopReturn: (() => void) | null = null;
let loadId = 0;
const reading = new Set<string>();
const limit = staleLimiter();
/** A little tap when a message from someone else has just arrived (not when the list first loads). */
const theirs = (threads: DmThread[]) => threads.reduce((n, t) => n + t.messages.filter((m) => !m.mine).length, 0);
function heard(before: DmThread[], after: DmThread[]) { if (theirs(after) > theirs(before)) haptic("receive"); }
let epoch = 0; // counts changes applied straight from the live connection

async function reload() {
  if (!who) return;
  const me = who, mine = ++loadId, e0 = epoch;
  try {
    const threads = buildThreads(await loadDms(me));
    if (mine !== loadId || who !== me) return;
    if (epoch !== e0) { void reload(); return; } // a message arrived while this was loading: this answer may be older than it
    set({ ...state, threads, status: "ready" });
    listenRooms("dms", [...threads.map((t) => t.id), `inbox-${me}`], onNudge); // the inbox is how a brand new conversation reaches you
    syncActive(me, threads.map((t) => t.id));
  } catch {
    if (mine === loadId && who === me) set({ ...state, status: "error" });
  }
}

/** The other person sent a message: show it now, ahead of the database's own change feed. */
async function onNudge(n: Nudge) {
  if (n.table !== "direct_messages" || n.op !== "upsert" || !who) return;
  const change = await fetchChange(n.table, n.id).catch(() => null);
  if (!change) return;
  const next = applyDmChange(state.threads, who, change);
  if (next) { epoch++; if (next !== state.threads) { heard(state.threads, next); set({ ...state, threads: next }); } } else void reload();
}

export function bindDms(userId: string) {
  if (!dmLive || who === userId) return;
  unbindDms();
  who = userId;
  try { hidden = JSON.parse(localStorage.getItem(HIDDEN + userId) ?? "{}") as Record<string, string>; } catch { hidden = {}; }
  const kept = readCache<DmThread[]>("dms", userId);
  set(kept ? { threads: kept, people: [], status: "ready" } : { threads: [], people: [], status: "loading" }); // last time's chats show straight away
  void reload();
  loadPeople(userId).then((people) => { if (who === userId) set({ ...state, people }); }).catch(() => undefined);
  stop = watchTables(`orbit-dm-${userId}`, ["direct_messages", "direct_conversations"], () => void reload(), (e) => {
    // A new message shows at once, without fetching every conversation again.
    const next = applyDmChange(state.threads, userId, e);
    if (!next) return false;
    epoch++;
    if (next !== state.threads) { heard(state.threads, next); set({ ...state, threads: next }); }
    return true;
  }, async () => {
    // Is the newest message in the database one we already show? If not, something was missed (for example the phone slept).
    const { data, error } = await supabase!.from("direct_messages").select("id").order("created_at", { ascending: false }).limit(1);
    const id = (data?.[0] as { id: string } | undefined)?.id;
    return !error && !!id && limit(id, !state.threads.some((t) => t.messages.some((m) => m.id === id)));
  });
  stopReturn = refreshOnReturn(() => void reload());
}
export function unbindDms() {
  if (!dmLive) return;
  stop?.(); stop = null; stopReturn?.(); stopReturn = null;
  who = null; hidden = {}; loadId++; reading.clear(); listenRooms("dms", [], onNudge); syncActive(null, []);
  set({ threads: [], people: [], status: "idle" });
}

const patchThread = (id: string, fn: (t: DmThread) => DmThread) => set({ ...state, threads: state.threads.map((t) => (t.id === id ? fn(t) : t)) });

export const dmActions = {
  /** Take a conversation out of my messages. Only on my side: the other person keeps it, and it returns if they send something new. */
  removeConversation(threadId: string) {
    const t = state.threads.find((x) => x.id === threadId);
    if (!t || !who) return;
    hidden = { ...hidden, [threadId]: newest(t) || new Date().toISOString() };
    try { localStorage.setItem(HIDDEN + who, JSON.stringify(hidden)); } catch { /* it just will not be remembered */ }
    set({ ...state });
  },
  /** Send a message. It shows at once and is saved in the background; if saving fails you are told and the real list comes back. */
  send(threadId: string, text: string) {
    const body = text.trim().slice(0, 2000);
    if (!body || !who) return;
    const cur = state.threads.find((t) => t.id === threadId);
    if (cur?.incoming) return; // answer the request first
    if (cur?.waiting && (cur.sent ?? 0) >= REQUEST_LIMIT) { notice.show({ icon: "alert", title: "Waiting for a reply", message: "You can send more once they reply or accept." }); return; }
    const me = who, id = crypto.randomUUID(), at = new Date().toISOString();
    haptic("send");
    set({ ...state, threads: addSent(state.threads, threadId, { id, text: body, at }) }); // shows now, and the conversation moves to the top
    dbRun("Sending that message", () => supabase!.from("direct_messages").insert({ id, conversation_id: threadId, sender_id: me, body }), () => void reload(), () => {
      const note = { table: "direct_messages", id, op: "upsert" } as const;
      sendNudge(threadId, note);
      const other = state.threads.find((t) => t.id === threadId)?.otherId;
      if (other) sendNudge(`inbox-${other}`, note);
    });
  },

  /** Open the conversation with this person, making it if it does not exist yet. Resolves to its id, or null if it could not be made. */
  async start(otherId: string): Promise<string | null> {
    if (!who) return null;
    const existing = state.threads.find((t) => t.otherId === otherId);
    if (existing) return existing.id;
    const me = who, id = crypto.randomUUID();
    // The database keeps each pair in one fixed order; if our guess at the order is refused, try the other.
    let { error } = await supabase!.from("direct_conversations").insert({ id, campus_key: await campusKey(), ...pairOf(me, otherId) });
    if (error && /check|violates/i.test(error.message) && !/row-level/i.test(error.message)) {
      ({ error } = await supabase!.from("direct_conversations").insert({ id, campus_key: await campusKey(), user_low: otherId, user_high: me }));
    }
    if (error) {
      const found = await supabase!.from("direct_conversations").select("id").or(`and(user_low.eq.${me},user_high.eq.${otherId}),and(user_low.eq.${otherId},user_high.eq.${me})`).limit(1);
      const there = (found.data ?? [])[0] as { id: string } | undefined;
      if (there) {
        // Asking for this person again brings back a chat you had removed from your list; hidden, it could not be opened.
        if (hidden[there.id]) { delete hidden[there.id]; try { localStorage.setItem(HIDDEN + me, JSON.stringify(hidden)); } catch { /* it just will not be remembered */ } }
        await reload();
        return there.id;
      }
      notice.show({ icon: "alert", title: "That chat did not start", message: error.message });
      return null;
    }
    await reload();
    return id;
  },

  /** Accept a message request (it becomes a normal conversation) or delete it (it disappears for you, and the sender is not told). */
  async answerRequest(threadId: string, accept: boolean): Promise<boolean> {
    if (!who) return false;
    const { error } = await supabase!.rpc("answer_message_request", { conv: threadId, accept });
    if (error) { notice.show({ icon: "alert", title: accept ? "Could not accept that" : "Could not delete that", message: "Check your connection and try again." }); return false; }
    await reload();
    return true;
  },

  /** Mark what the other person sent as read. Safe to call again and again. */
  markRead(threadId: string) {
    const t = state.threads.find((x) => x.id === threadId);
    if (!t || !t.unread || !who || reading.has(threadId)) return;
    const me = who;
    reading.add(threadId);
    patchThread(threadId, (x) => ({ ...x, unread: 0 }));
    Promise.resolve(supabase!.from("direct_messages").update({ read_at: new Date().toISOString() }).eq("conversation_id", threadId).neq("sender_id", me).is("read_at", null))
      .then(() => undefined, () => undefined)
      .then(() => { reading.delete(threadId); });
  },
};

async function campusKey(): Promise<string> {
  const { data, error } = await supabase!.from("campus_memberships").select("campus_key").limit(1);
  if (error || !data?.[0]) throw new Error("Join a campus first.");
  return (data[0] as { campus_key: string }).campus_key;
}

export const useDms = () => useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => state);
/** Unread messages in your real conversations. Message requests are counted separately (see requestCount), so a stranger cannot fill your unread number. */
export const unreadDms = (threads: DmThread[]) => threads.reduce((n, t) => n + (t.incoming ? 0 : t.unread), 0);
/** People who wrote to you without being your friend and are waiting for you to accept or delete. */
export const requestCount = (threads: DmThread[]) => threads.filter((t) => t.incoming).length;

/** Someone changed their name or picture: look the names up again. */
if (typeof window !== "undefined") window.addEventListener("orbit-people-changed", () => { if (who) void reload(); });
