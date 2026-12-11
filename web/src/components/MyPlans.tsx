import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronLeft, ChevronRight, Plus, Settings, SlidersHorizontal } from "lucide-react";
import Dropdown from "./Dropdown";
import PlanGrid, { addDays, daysOf, type View } from "./PlanGrid";
import PlanInspector from "./PlanInspector";
import ClassesPanel from "./ClassesPanel";
import { Composer, ItemDetails, Pane, localInput, type NewPlan } from "./PlanDrawer";
import { useHang } from "../lib/hangouts";
import { useReminders } from "../lib/reminders";
import { useSpace } from "../lib/roommates";
import { useClasses } from "../lib/classes";
import { useCampusEvents } from "../lib/campusEvents";
import { useIsStaff } from "../lib/accountKind";
import { itemsFor, type Item, type Show, type Source } from "../lib/planItems";

const KEY = "orbit-calendar";
type Prefs = { view: View } & Show;
const START: Prefs = { view: "week", hidden: [], allEvents: false, declined: false };
const read = (): Prefs => { try { return { ...START, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Prefs>) }; } catch { return START; } };
const VIEWS: View[] = ["day", "week", "month", "agenda"];

/** The month at a glance: pick a day and the whole calendar goes there. */
function MiniMonth({ at, onDay, busy }: { at: Date; onDay: (d: Date) => void; busy: Set<string> }) {
  const [shown, setShown] = useState(() => new Date(at.getFullYear(), at.getMonth(), 1));
  useEffect(() => setShown(new Date(at.getFullYear(), at.getMonth(), 1)), [at.getFullYear(), at.getMonth()]); // eslint-disable-line react-hooks/exhaustive-deps
  const lead = shown.getDay();
  const total = new Date(shown.getFullYear(), shown.getMonth() + 1, 0).getDate();
  // Whole weeks, with the days of the months either side filled in faintly.
  const cells = Array.from({ length: Math.ceil((lead + total) / 7) * 7 }, (_, i) => new Date(shown.getFullYear(), shown.getMonth(), i - lead + 1));
  const today = new Date().toDateString();
  const turn = (n: number) => setShown(new Date(shown.getFullYear(), shown.getMonth() + n, 1));
  return (
    <div className="pm pc-card">
      <header>
        <b>{shown.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</b>
        <button type="button" aria-label="Previous month" onClick={() => turn(-1)}><ChevronLeft size={15} aria-hidden="true" /></button>
        <button type="button" aria-label="Next month" onClick={() => turn(1)}><ChevronRight size={15} aria-hidden="true" /></button>
      </header>
      <div className="pm-grid">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((w) => <span key={w} aria-hidden="true">{w}</span>)}
        {cells.map((d) => {
          const k = d.toDateString();
          const out = d.getMonth() !== shown.getMonth();
          return <button key={k} type="button" className={[k === today ? "today" : "", busy.has(k) ? "busy" : "", out ? "out" : ""].join(" ").trim() || undefined} aria-pressed={k === at.toDateString()} aria-label={d.toLocaleDateString(undefined, { dateStyle: "full" }) + (busy.has(k) ? ", has something on" : "")} onClick={() => onDay(d)}>{d.getDate()}</button>;
        })}
      </div>
    </div>
  );
}

/** My plans as one calendar: choose on the left, see the time in the middle, act on the right. */
export default function MyPlans({ day, onDay, openSchedule }: { day: string; onDay: (key: string) => void; openSchedule: boolean }) {
  const { groups, hangouts } = useHang();
  const reminders = useReminders();
  const space = useSpace();
  const classes = useClasses();
  const events = useCampusEvents().events;
  const staff = useIsStaff();
  const nav = useNavigate();
  const [prefs, setPrefs] = useState(read);
  // The right column shows the picked day, unless one of these has taken it over.
  const [pane, setPane] = useState<{ item: Item } | "new" | "schedule" | null>(openSchedule ? "schedule" : null);
  const shut = () => setPane(null);
  const setOpen = (item: Item) => setPane({ item });
  const [draft, setDraft] = useState<NewPlan>({ title: "", place: "", at: "", minutes: 60 });
  const [filters, setFilters] = useState(false);
  const [managing, setManaging] = useState(false);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private window */ } }, [prefs]);
  useEffect(() => { if (openSchedule) setPane("schedule"); }, [openSchedule]);

  const at = new Date(day);
  // Moving to another day puts the day panel back, but leaves a half-written plan where it is.
  const go = (d: Date) => { onDay(d.toDateString()); setPane((p) => (p && typeof p === "object" ? null : p)); };
  const data = { groups, hangouts, classes, events, reminders, tasks: space?.tasks ?? [] };
  const items = itemsFor({ ...data, days: daysOf(prefs.view, at) }, prefs);
  const picked = itemsFor({ ...data, days: [at] }, prefs).get(at.toDateString()) ?? [];
  // Dots in the small month: your own things, not weekly classes (they would mark every day).
  const month = Array.from({ length: 31 }, (_, i) => new Date(at.getFullYear(), at.getMonth(), i + 1));
  const busy = new Set([...itemsFor({ ...data, classes: [], days: month }, prefs)].filter(([, l]) => l.length).map(([k]) => k));

  const step = (n: number) => go(prefs.view === "month" ? new Date(at.getFullYear(), at.getMonth() + n, 1) : addDays(at, n * (prefs.view === "day" ? 1 : prefs.view === "week" ? 7 : 14)));
  const days = daysOf(prefs.view, at);
  const short = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const title = prefs.view === "day" ? at.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })
    : prefs.view === "month" ? at.toLocaleDateString(undefined, { month: "long", year: "numeric" })
    : `${short(days[0])} – ${days[0].getMonth() === days[days.length - 1].getMonth() ? days[days.length - 1].getDate() : short(days[days.length - 1])}`;

  /** A new plan on a day: at the time pressed, or the next whole hour. */
  const start = (d: Date, minutes?: number) => {
    const now = new Date();
    const m = minutes ?? (d.toDateString() === now.toDateString() ? Math.min(23, now.getHours() + 1) * 60 : 12 * 60);
    setDraft((x) => ({ ...x, at: localInput(new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(m / 60), m % 60)) }));
    setPane("new");
  };
  const invite = () => {
    // Find a time keeps its draft here, so what was typed comes along.
    try {
      const had = JSON.parse(sessionStorage.getItem("orbit-find-draft") ?? "{}") as object;
      sessionStorage.setItem("orbit-find-draft", JSON.stringify({ ...had, title: draft.title, place: draft.place, duration: draft.minutes }));
    } catch { /* private window */ }
    nav("/app/plans?tab=free");
  };
  const draftDay = draft.at ? new Date(draft.at) : at;

  const SOURCES: { id: Source; label: string }[] = [
    { id: "plan", label: "Plans" },
    { id: "class", label: staff ? "Work hours" : "Classes" },
    { id: "event", label: "Campus events" },
    { id: "reminder", label: "Reminders" },
    ...(space ? [{ id: "chore" as const, label: "Chores" }] : []),
  ];
  const flip = (s: Source) => setPrefs((p) => ({ ...p, hidden: p.hidden.includes(s) ? p.hidden.filter((x) => x !== s) : [...p.hidden, s] }));

  return (
    <div className="pc-wrap">
      <div className="pc" data-staff={staff ? "" : undefined}>
        <div className="pc-side" data-open={filters ? "" : undefined}>
          <MiniMonth at={at} onDay={go} busy={busy} />
          <div className="pc-card">
            <fieldset className="pc-cals">
              <legend>Calendars</legend>
              {SOURCES.map((x) => (
                <label key={x.id} className={`s-${x.id}`}><i aria-hidden="true" /><span>{x.label}</span><input type="checkbox" checked={!prefs.hidden.includes(x.id)} onChange={() => flip(x.id)} /><u aria-hidden="true"><Check size={12} strokeWidth={3} /></u></label>
              ))}
            </fieldset>
            <button type="button" className="pc-manage" aria-expanded={managing} onClick={() => setManaging((v) => !v)}><Settings size={16} aria-hidden="true" />Manage calendars</button>
            {managing && (
              <div className="pc-cals pc-extra">
                <label><span>All campus events</span><input type="checkbox" checked={prefs.allEvents} onChange={(e) => setPrefs({ ...prefs, allEvents: e.target.checked })} /><u aria-hidden="true"><Check size={12} strokeWidth={3} /></u></label>
                <label><span>Declined plans</span><input type="checkbox" checked={prefs.declined} onChange={(e) => setPrefs({ ...prefs, declined: e.target.checked })} /><u aria-hidden="true"><Check size={12} strokeWidth={3} /></u></label>
                <button type="button" className="link-btn" onClick={() => setPane("schedule")}>{staff ? "Set my work hours" : "Set my class schedule"}</button>
              </div>
            )}
          </div>
        </div>

        <section className="pc-main" aria-label="Calendar">
          <header className="pc-bar">
            <h2>{title}</h2>
            <div className="pc-nav">
              <button type="button" aria-label="Earlier" onClick={() => step(-1)}><ChevronLeft size={16} aria-hidden="true" /></button>
              <button type="button" aria-label="Later" onClick={() => step(1)}><ChevronRight size={16} aria-hidden="true" /></button>
            </div>
            <button type="button" className="pc-btn" onClick={() => go(new Date())}>Today</button>
            <Dropdown className="fit pc-view" label="View" value={prefs.view} onChange={(v) => setPrefs({ ...prefs, view: v })} options={VIEWS.map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />
            <button type="button" className="pc-btn pc-filter" aria-expanded={filters} onClick={() => setFilters((v) => !v)}><SlidersHorizontal size={15} aria-hidden="true" />Calendars</button>
            <button type="button" className="pc-btn" onClick={() => start(at)}><Plus size={16} aria-hidden="true" />New plan</button>
          </header>
          <PlanGrid view={prefs.view} at={at} items={items} onDay={go} onOpen={setOpen} onSlot={(d, m) => { go(d); start(d, m); }} />
        </section>

        {pane === "new" ? (
          <Composer key="new" draft={draft} onChange={setDraft} list={itemsFor({ ...data, days: [draftDay] }, { hidden: [], allEvents: false, declined: false }).get(draftDay.toDateString()) ?? []} onClose={shut} onInvite={invite} />
        ) : pane === "schedule" ? (
          <Pane key="schedule" title={staff ? "Work hours" : "Class schedule"} onClose={shut}><ClassesPanel startOpen /></Pane>
        ) : pane ? (
          <ItemDetails key={pane.item.key} item={pane.item} onClose={shut} onSchedule={() => setPane("schedule")} />
        ) : (
          <PlanInspector at={at} list={picked} onOpen={setOpen} onNew={() => start(at)} onDayView={() => setPrefs({ ...prefs, view: "day" })} />
        )}
      </div>
    </div>
  );
}
