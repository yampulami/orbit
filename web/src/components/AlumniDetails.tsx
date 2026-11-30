import { useEffect, useState, type FormEvent } from "react";
import { useMyAlumDetails, type AlumDetails as Details, NO_DETAILS } from "../lib/alumni";
import { useGraduation } from "../lib/graduation";
import { notice } from "../lib/notice";

/** In Edit profile, for verified graduates only. Everything here is optional: a graduate owes nothing. The switch keeps them out of alumni search. */
export default function AlumniDetails({ userId }: { userId: string }) {
  const { grad } = useGraduation(userId);
  if (grad?.status !== "verified") return null;
  return <Form userId={userId} year={grad.year} />;
}

function Form({ userId, year }: { userId: string; year: number }) {
  const { details, save } = useMyAlumDetails(userId, year);
  const [f, setF] = useState<Details>(NO_DETAILS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (details) setF(details); }, [details]);
  if (!details) return null;
  const set = <K extends keyof Details>(k: K, v: Details[K]) => { setF((x) => ({ ...x, [k]: v })); setError(""); };
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const p = await save(f);
    setBusy(false);
    if (p) { setError(p); return; }
    notice.show({ icon: "calendar", title: "Saved", message: f.listed ? "This shows on your profile and in alumni search." : "You are not shown in alumni search.", ms: 4500 });
  }
  return (
    <section className="track alum-details" aria-labelledby="alum-details-h">
      <form className="al-form" onSubmit={submit}>
        <div>
          <h2 id="alum-details-h">Alumni, class of {year}</h2>
          <p className="muted">All optional. Add what you like, so students know what to ask you.</p>
        </div>
        <div className="al-fields">
          <label>Company<input maxLength={80} value={f.company} onChange={(e) => set("company", e.target.value)} /></label>
          <label>Job title<input maxLength={80} value={f.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} /></label>
          <label>Industry<input maxLength={60} value={f.industry} onChange={(e) => set("industry", e.target.value)} /></label>
          <label>What you studied<input maxLength={80} value={f.field} onChange={(e) => set("field", e.target.value)} /></label>
        </div>
        <label>A line for students<textarea rows={2} maxLength={300} value={f.about} onChange={(e) => set("about", e.target.value)} /></label>
        <div className="notif-row">
          <span id="alum-listed">Show me when people search alumni</span>
          <button type="button" role="switch" aria-checked={f.listed} aria-labelledby="alum-listed" className="switch" onClick={() => set("listed", !f.listed)}><span /></button>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="al-actions"><button className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button></div>
      </form>
    </section>
  );
}
