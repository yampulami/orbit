import { useEffect, useSyncExternalStore } from "react";
import { useAuth } from "./auth";
import { supabase } from "./supabase";

/** Student, or someone who works at the school. This only decides what the app shows (work hours instead of classes, no graduation or roommates).
 *  It gives no powers: those come from the campus_hosts roles. What the person chose wins; someone who never chose, but whose role came from the
 *  school's staff directory or a verified staff page, is staff. */
export type Kind = "student" | "staff";

const key = (id: string) => `orbit-kind:${id}`;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const asKind = (v: unknown): Kind | null => (v === "staff" || v === "student" ? v : null);

const guessed = new Map<string, Kind>();
const asked = new Set<string>();

const chosen = (id: string): Kind | null => { try { return asKind(localStorage.getItem(key(id))); } catch { return null; } };
export const kindOf = (id: string | undefined): Kind => (id ? chosen(id) ?? guessed.get(id) ?? "student" : "student");

/** Keeps the choice on this device. */
export function keepKind(id: string, kind: Kind) {
  try { localStorage.setItem(key(id), kind); } catch { /* it still holds until the page is closed */ guessed.set(id, kind); }
  emit();
}

/** The person changed it: keep it here and on their profile. Returns what went wrong, if the profile could not be saved. */
export async function setKind(id: string, kind: Kind): Promise<string | null> {
  keepKind(id, kind);
  if (!supabase) return null;
  const { error } = await supabase.from("student_profiles").update({ kind }).eq("user_id", id);
  return error ? "Saved on this device only. It could not be saved to your account." : null;
}

/** Reads what the account says, once per visit. Quiet when the database has no such column yet. */
export async function loadKind(id: string, again = false): Promise<void> {
  if (!supabase || (asked.has(id) && !again)) return;
  asked.add(id);
  try {
    const row = await supabase.from("student_profiles").select("kind").eq("user_id", id).maybeSingle();
    const saved = asKind((row.data as { kind?: unknown } | null)?.kind);
    if (saved) { keepKind(id, saved); return; }
    const host = await supabase.from("campus_hosts").select("source").eq("user_id", id).maybeSingle();
    const source = (host.data as { source?: string } | null)?.source;
    if (source === "directory" || source === "claim") { guessed.set(id, "staff"); emit(); }
  } catch { asked.delete(id); }
}

export function useIsStaff(): boolean {
  const { session } = useAuth();
  const id = session?.user.id;
  useEffect(() => { if (id) void loadKind(id); }, [id]);
  return useSyncExternalStore(subscribe, () => kindOf(id) === "staff");
}
