import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";

/** A verified graduate as search and profiles show them. Work details are optional, so any of them may be blank. */
export type Alum = { id: string; name: string; gradYear: number; field: string; company: string; jobTitle: string; industry: string; about: string };
/** What a graduate may add about themselves, and the one switch that keeps them out of alumni search. */
export type AlumDetails = { field: string; company: string; jobTitle: string; industry: string; about: string; listed: boolean };
export const NO_DETAILS: AlumDetails = { field: "", company: "", jobTitle: "", industry: "", about: "", listed: true };

/** Sample people for the demo, which has no database. */
const DEMO: Alum[] = [
  { id: "demo-a1", name: "Priya Shrestha", gradYear: 2024, field: "Computer Science", company: "Northwind Software", jobTitle: "Software Engineer", industry: "Technology", about: "Happy to look at resumes and tell you what the interviews were like." },
  { id: "demo-a2", name: "Daniel Okafor", gradYear: 2023, field: "Business", company: "Harbor Health", jobTitle: "Operations Analyst", industry: "Healthcare", about: "" },
  { id: "demo-a3", name: "Maya Lopez", gradYear: 2022, field: "", company: "", jobTitle: "", industry: "", about: "" },
];

type Row = { user_id: string; name: string; grad_year: number; field: string; company: string; job_title: string; industry: string; about: string };

/** The graduates search can show. Loaded only once something asks (`wanted`), and kept for a minute so typing does not ask again and again. */
let cache: { at: number; who: string; list: Alum[] } | null = null;
const FRESH = 60_000;

export function useAlumniList(wanted: boolean, me: string | undefined): { list: Alum[]; ready: boolean; failed: boolean } {
  const [list, setList] = useState<Alum[]>([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!wanted) return;
    if (!supabase) { setList(DEMO); setReady(true); return; }
    if (!me) return;
    if (cache && cache.who === me && Date.now() - cache.at < FRESH) { setList(cache.list); setReady(true); setFailed(false); return; }
    let alive = true;
    void supabase.rpc("alumni_search").then(({ data, error }) => {
      if (!alive) return;
      if (error) { setFailed(true); setReady(true); return; } // a failed read must not look like a campus with no graduates
      const rows = ((data ?? []) as Row[]).map((r) => ({ id: r.user_id, name: r.name, gradYear: r.grad_year, field: r.field, company: r.company, jobTitle: r.job_title, industry: r.industry, about: r.about }));
      cache = { at: Date.now(), who: me, list: rows };
      setList(rows); setReady(true); setFailed(false);
    });
    return () => { alive = false; };
  }, [wanted, me]);
  return { list, ready, failed };
}

const clean = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);

/** A verified graduate's own optional details. `undefined` while loading. */
export function useMyAlumDetails(me: string | undefined, year: number | undefined) {
  const [details, setDetails] = useState<AlumDetails | undefined>(undefined);
  const reload = useCallback(async () => {
    if (!supabase || !me) { setDetails(NO_DETAILS); return; }
    const { data, error } = await supabase.from("alumni_profiles").select("field,company,job_title,industry,about,listed").eq("user_id", me).maybeSingle();
    if (error) return;
    const r = data as { field: string; company: string; job_title: string; industry: string; about: string; listed: boolean } | null;
    setDetails(r ? { field: r.field, company: r.company, jobTitle: r.job_title, industry: r.industry, about: r.about, listed: r.listed } : NO_DETAILS);
  }, [me]);
  useEffect(() => { void reload(); }, [reload]);

  /** Resolves to a message to show, or null. */
  async function save(f: AlumDetails): Promise<string | null> {
    if (!supabase || !me || !year) return "This needs an account on the server.";
    const ck = await supabase.from("student_profiles").select("campus_key").eq("user_id", me).maybeSingle();
    const campus = (ck.data as { campus_key: string } | null)?.campus_key;
    if (!campus) return "Finish setting up your profile first.";
    const { error } = await supabase.from("alumni_profiles").upsert({
      user_id: me, campus_key: campus, grad_year: year, field: clean(f.field, 80), company: clean(f.company, 80), job_title: clean(f.jobTitle, 80),
      industry: clean(f.industry, 60), about: clean(f.about, 300), listed: f.listed, updated_at: new Date().toISOString(),
    });
    if (error) return "That did not save. Try again.";
    cache = null;
    await reload();
    return null;
  }
  return { details, save };
}
