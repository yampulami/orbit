import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";

/** Free now: a status that you switch on, that only the friends you picked see, and that ends by itself. No location, nothing from your schedule. */
export const INTENTS = [
  { id: "coffee", label: "Coffee" },
  { id: "study", label: "Study" },
  { id: "lunch", label: "Lunch" },
  { id: "hang", label: "Just hang out" },
  { id: "gym", label: "Gym" },
  { id: "other", label: "Something else" },
] as const;
export type Intent = (typeof INTENTS)[number]["id"];
export type Status = { intent: Intent; until: Date };
export type FriendStatus = Status & { id: string };

/** An ended status is no status. */
export const stillOn = <T extends Status>(s: T | null | undefined, now: Date): T | null => (s && s.until.getTime() > now.getTime() ? s : null);

const DEMO = "orbit-demo-presence";
const MISSING = /function|does not exist|schema cache/i;
const readDemo = (): Status | null => {
  try { const s = JSON.parse(localStorage.getItem(DEMO) ?? "null") as { intent: Intent; until: string } | null; return s ? { intent: s.intent, until: new Date(s.until) } : null; } catch { return null; }
};

export function usePresence(me: string) {
  const [mine, setMine] = useState<Status | null>(null);
  const [friends, setFriends] = useState<FriendStatus[]>([]);
  /** False until the database has the table; the page says so instead of failing. */
  const [available, setAvailable] = useState(true);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const reload = useCallback(async () => {
    if (!supabase) { setMine(readDemo()); setReady(true); return; }
    const [own, others] = await Promise.all([
      supabase.from("presence_status").select("intent,expires_at").eq("owner_id", me).maybeSingle(),
      supabase.rpc("friends_presence"),
    ]);
    if (others.error && MISSING.test(others.error.message)) { setAvailable(false); setReady(true); return; }
    const row = own.data as { intent: Intent; expires_at: string } | null;
    setMine(row ? { intent: row.intent, until: new Date(row.expires_at) } : null);
    setFriends(((others.data ?? []) as { owner_id: string; intent: Intent; expires_at: string }[]).map((r) => ({ id: r.owner_id, intent: r.intent, until: new Date(r.expires_at) })));
    setReady(true);
  }, [me]);

  useEffect(() => {
    void reload();
    const clockTick = window.setInterval(() => setNow(new Date()), 30000);
    const refresh = window.setInterval(() => void reload(), 120000);
    return () => { window.clearInterval(clockTick); window.clearInterval(refresh); };
  }, [reload]);

  async function turnOn(intent: Intent, minutes: number, audience: string[]): Promise<string | null> {
    const until = new Date(Date.now() + minutes * 60000);
    if (supabase) {
      const { error } = await supabase.rpc("set_presence", { intent_: intent, minutes_: minutes, audience_: audience });
      if (error) return MISSING.test(error.message) ? "Free now is not switched on yet." : /intent_check/.test(error.message) ? "That activity is not switched on yet. Pick another." : error.message;
    } else {
      try { localStorage.setItem(DEMO, JSON.stringify({ intent, until: until.toISOString() })); } catch { /* ignore */ }
    }
    setNow(new Date());
    setMine({ intent, until });
    return null;
  }

  async function turnOff(): Promise<string | null> {
    if (supabase) {
      const { error } = await supabase.rpc("clear_presence");
      if (error) return error.message;
    } else {
      try { localStorage.removeItem(DEMO); } catch { /* ignore */ }
    }
    setMine(null);
    return null;
  }

  return { ready, available, mine: stillOn(mine, now), friends: friends.filter((f) => stillOn(f, now)), turnOn, turnOff, now };
}
