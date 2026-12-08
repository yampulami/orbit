import { SweepLi, SweepUl } from "./Sweep";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { CalendarDays, ChevronDown, GraduationCap, MapPin, Plus, Trash2, Upload } from "lucide-react";
import { parseIcs, type IcsResult, type ImportedClass } from "../lib/icsImport";
import { googleCalendarReady, importFromGoogle, loadGoogle } from "../lib/googleCalendar";
import { DAY_LETTERS, DAY_NAMES, WEEK_ORDER, classActions, clockLabel, overlapping, useClasses } from "../lib/classes";
import { useIsStaff } from "../lib/accountKind";
import { undo } from "../lib/undo";
import { notice } from "../lib/notice";
import TimePicker from "./TimePicker";
import EmptyState from "./EmptyState";

/** The words for the weekly schedule: classes for a student, work hours for staff. */
const WORDS = {
  student: { title: "Class schedule", one: "class", many: "classes", label: "Class", eg: "e.g. Calculus II", empty: "No classes yet", why: "Add your classes once and Orbit shows them on your week and reminds you what is next." },
  staff: { title: "Work hours", one: "time", many: "times", label: "What", eg: "e.g. Office hours", empty: "No work hours yet", why: "Add the hours you work once and Orbit shows them on your week, so people only see you as free when you are." },
};

/** The weekly class schedule: what is there, and a quick way to add a class. It appears on the week board and in "Coming up". */
export default function ClassesPanel({ startOpen = false }: { startOpen?: boolean } = {}) {
  const classes = useClasses();
  const w = WORDS[useIsStaff() ? "staff" : "student"];
  const count = (n: number) => `${n} ${n === 1 ? w.one : w.many}`;
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(startOpen);
  const [name, setName] = useState("");
  const [place, setPlace] = useState("");
  const [days, setDays] = useState<number[]>([1, 3]);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("10:15");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<{ classes: ImportedClass[]; skipped: number; keep: boolean[] } | null>(null);
  const [importNote, setImportNote] = useState("");

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setImportNote("");
    if (f.size > 2_000_000) { setImportNote("That file is too big to be a calendar."); return; }
    offer(parseIcs(await f.text()), "That does not look like a calendar file (.ics).");
  }
  /** Shows what was found, with anything already on the schedule left unticked. */
  function offer(parsed: IcsResult, nothing: string) {
    if (parsed.classes.length === 0) { setImportNote(parsed.skipped > 0 ? "That calendar has no weekly repeating events, so there is nothing to import." : nothing); setFound(null); return; }
    setFound({ ...parsed, keep: parsed.classes.map((c) => !classes.some((x) => x.name === c.name && x.start === c.start && x.end === c.end)) });
  }
  // Google's script is fetched when the panel opens, so its sign in window can open straight from the click
  useEffect(() => { if (shown && googleCalendarReady) void loadGoogle(); }, [shown]);
  const [asking, setAsking] = useState(false);
  async function fromGoogle() {
    setImportNote(""); setFound(null); setAsking(true);
    try { offer(await importFromGoogle(), "No weekly repeating events were found in your Google Calendar."); }
    catch (err) { setImportNote((err as Error).message); }
    finally { setAsking(false); }
  }
  // for each class found: the one it would run into, on the schedule already or ticked above it
  const clashes = (found?.classes ?? []).map((c, i) => overlapping(c, [...classes, ...found!.classes.slice(0, i).filter((_, j) => found!.keep[j])]));
  const picked = found ? found.keep.filter((k, i) => k && !clashes[i]).length : 0;
  function addFound() {
    if (!found) return;
    let added = 0;
    found.classes.forEach((c, i) => { if (found.keep[i] && !clashes[i] && !classActions.add({ name: c.name, place: c.place, days: c.days, start: c.start, end: c.end })) added++; });
    notice.show({ icon: "calendar", title: `${count(added)} imported`, message: "They show on your week board and in Free time.", ms: 3500 });
    setFound(null);
  }

  function add(e: FormEvent) {
    e.preventDefault();
    const bad = classActions.add({ name, place, days, start, end });
    if (bad) { setError(bad); return; }
    notice.show({ icon: "calendar", title: `${name.trim()} is on your schedule`, message: "It shows on the week board and in Coming up.", ms: 3500 });
    setName(""); setPlace(""); setError(""); setOpen(false);
  }
  function remove(id: string, label: string) {
    const gone = classActions.remove(id);
    if (gone) undo.show(`${label} removed`, { onUndo: () => classActions.restore(gone.item, gone.index), commit: () => {} });
  }
  const toggle = (d: number) => { setDays((s) => (s.includes(d) ? s.filter((x) => x !== d) : [...s, d])); setError(""); };

  return (
    <section className="classes" aria-label={w.title}>
      <header className="fold-head">
        <button type="button" className="fold-title" aria-expanded={shown} onClick={() => setShown((v) => !v)}>
          <GraduationCap size={15} aria-hidden="true" /><b>{w.title}</b><small>{classes.length === 0 ? "none yet" : count(classes.length)}</small><ChevronDown size={16} className="fold-chev" aria-hidden="true" />
        </button>
        {shown && (
          <span className="class-head-btns">
            {googleCalendarReady && <button type="button" className="btn sm" disabled={asking} onClick={() => void fromGoogle()}><CalendarDays size={15} aria-hidden="true" />{asking ? "Reading…" : "Google Calendar"}</button>}
            <button type="button" className="btn sm" onClick={() => fileRef.current?.click()}><Upload size={15} aria-hidden="true" />{googleCalendarReady ? "File" : "Import"}</button>
            <button type="button" className="btn sm" aria-expanded={open} onClick={() => { setOpen((v) => !v); setError(""); }}><Plus size={15} aria-hidden="true" />Add</button>
          </span>
        )}
        <input ref={fileRef} type="file" accept=".ics,text/calendar" className="sr" tabIndex={-1} aria-label="Choose a calendar file to import" onChange={(e) => void pick(e)} />
      </header>
      {shown && <>
      {importNote && <p className="error" role="alert">{importNote}</p>}
      {found && (
        <div className="class-import" role="group" aria-label="Found in the calendar">
          <p><b>{found.classes.length} weekly {found.classes.length === 1 ? w.one : w.many} found.</b>{found.skipped > 0 ? ` ${found.skipped} one-off ${found.skipped === 1 ? "event was" : "events were"} left out.` : ""} Untick any you do not want.</p>
          <SweepUl>
            {found.classes.map((c, i) => (
              <SweepLi key={i}><label><input type="checkbox" checked={found.keep[i] && !clashes[i]} disabled={!!clashes[i]} onChange={() => setFound({ ...found, keep: found.keep.map((k, j) => (j === i ? !k : k)) })} /> <span><b>{c.name}</b> {WEEK_ORDER.filter((d) => c.days.includes(d)).map((d) => DAY_NAMES[d].slice(0, 3)).join(" ")} · {clockLabel(c.start)}–{clockLabel(c.end)}{c.place ? ` · ${c.place}` : ""}{clashes[i] && <em className="class-clash">{clashes[i]!.name === c.name && clashes[i]!.start === c.start ? "Already on your schedule" : `Overlaps ${clashes[i]!.name}`}</em>}</span></label></SweepLi>
            ))}
          </SweepUl>
          <div className="class-import-btns"><button type="button" className="btn primary" disabled={!picked} onClick={addFound}>Add {picked}</button><button type="button" className="btn" onClick={() => setFound(null)}>Cancel</button></div>
        </div>
      )}

      {open && (
        <form className="class-form" onSubmit={add}>
          <label className="field">{w.label}<input autoFocus value={name} onChange={(e) => { setName(e.target.value); setError(""); }} placeholder={w.eg} maxLength={60} /></label>
          <label className="field">Where (optional)<input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="e.g. Smith Hall 204" maxLength={60} /></label>
          <div role="group" aria-label="Days it meets" className="class-days">
            {WEEK_ORDER.map((d) => <button key={d} type="button" aria-pressed={days.includes(d)} aria-label={DAY_NAMES[d]} onClick={() => toggle(d)}>{DAY_LETTERS[d]}</button>)}
          </div>
          <div className="class-times"><span>Starts</span><TimePicker value={start} onChange={setStart} /></div>
          <div className="class-times"><span>Ends</span><TimePicker value={end} onChange={setEnd} /></div>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary">Add to my schedule</button>
        </form>
      )}

      {classes.length === 0 && !open ? (
        <EmptyState icon={GraduationCap} title={w.empty}>{w.why}</EmptyState>
      ) : (
        <SweepUl className="class-list">
          {[...classes].sort((a, b) => a.start.localeCompare(b.start)).map((c) => (
            <SweepLi key={c.id}>
              <div>
                <strong>{c.name}</strong>
                <span>{WEEK_ORDER.filter((d) => c.days.includes(d)).map((d) => DAY_NAMES[d].slice(0, 3)).join(" ")} · {clockLabel(c.start)}–{clockLabel(c.end)}</span>
                {c.place && <span><MapPin size={12} aria-hidden="true" /> {c.place}</span>}
              </div>
              <button type="button" className="ghost-btn" aria-label={`Remove ${c.name}`} onClick={() => remove(c.id, c.name)}><Trash2 size={15} aria-hidden="true" /></button>
            </SweepLi>
          ))}
        </SweepUl>
      )}
      </>}
    </section>
  );
}
