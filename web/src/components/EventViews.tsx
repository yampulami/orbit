import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { hostedBy, type CampusEvent } from "../lib/campusEvents";
import { classesOn, clockLabel, type ClassSlot } from "../lib/classes";
import { countdown, eventFlavor, hueFor } from "../lib/look";
import { primaryFor, weekOf } from "../lib/eventTools";
import { eventTimes } from "./EventCard";
import EventAction from "./EventAction";

type Open = (e: CampusEvent, manage?: boolean) => void;
const hour = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }).replace(":00", "");

/** The one event to look at first: a panel, not another row. */
export function FeaturedEvent({ e, conflict, onOpen }: { e: CampusEvent; conflict: string | null; onOpen: Open }) {
  const flavor = eventFlavor(e.title, e.description);
  const s = new Date(e.startsAt), today = s.toDateString() === new Date().toDateString();
  const kick = `${today ? (s.getHours() >= 17 ? "Tonight" : "Today") : s.toLocaleDateString(undefined, { weekday: "long" })}${flavor ? ` / ${flavor.label}` : ""}`;
  const when = countdown(e.startsAt, e.endsAt, new Date());
  const kind = primaryFor(e, conflict);
  const quick = kind === "join" || kind === "directions" || kind === "meeting" || kind === "conflict";
  const state = e.mineHost ? `Hosting • ${e.going} attending` : e.mine === "going" ? `Going • ${e.going} attending` : `${e.going} going`;
  return (
    <article className="ev-feature" style={{ ["--h" as string]: hueFor(e.host) }}>
      <p className="ev-kick"><span>{kick}</span>{e.kind === "official" && <b>Official</b>}</p>
      <h3><button type="button" className="ev-open" onClick={() => onOpen(e)}>{e.title}</button></h3>
      <p className="ev-fmeta">{eventTimes(e)}{e.place ? ` • ${e.place}` : ""}</p>
      <div className="ev-ffoot">
        <span className="ev-fstate">{state}{when.tone !== "past" && <i> • {when.text}</i>}</span>
        <span className="ev-fact">
          {quick && <EventAction e={e} conflict={conflict} onOpen={onOpen} />}
          <button type="button" className={"btn" + (quick ? "" : " dark")} onClick={() => onOpen(e)}>Event details</button>
        </span>
      </div>
    </article>
  );
}

/** One line for an event further off: day, hour, title. */
export function AgendaRow({ e, onOpen }: { e: CampusEvent; onOpen: Open }) {
  const d = new Date(e.startsAt);
  return (
    <li>
      <button type="button" className="ev-agenda" onClick={() => onOpen(e)} aria-label={`${e.title}, ${d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} at ${hour(e.startsAt)}. Open details`}>
        <span className="ag-day">{d.toLocaleDateString(undefined, { weekday: "short" })} {d.getDate()}</span>
        <span className="ag-time">{hour(e.startsAt)}</span>
        <span className="ag-title">{e.title}</span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </li>
  );
}

/** A month with the events on their days. */
export function MonthView({ events, onOpen }: { events: CampusEvent[]; onOpen: Open }) {
  const now = new Date();
  const [shown, setShown] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const first = (shown.getDay() + 6) % 7;
  const days = new Date(shown.getFullYear(), shown.getMonth() + 1, 0).getDate();
  return (
    <section className="ev-month" aria-label="Calendar">
      <header>
        <strong>{shown.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</strong>
        <span>
          <button type="button" aria-label="Previous month" onClick={() => setShown(new Date(shown.getFullYear(), shown.getMonth() - 1, 1))}><ChevronLeft size={16} aria-hidden="true" /></button>
          <button type="button" aria-label="Next month" onClick={() => setShown(new Date(shown.getFullYear(), shown.getMonth() + 1, 1))}><ChevronRight size={16} aria-hidden="true" /></button>
        </span>
      </header>
      <div className="mv-grid">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => <span key={w} className="mv-dow">{w}</span>)}
        {Array.from({ length: first }, (_, i) => <span key={"b" + i} className="mv-blank" />)}
        {Array.from({ length: days }, (_, i) => {
          const d = new Date(shown.getFullYear(), shown.getMonth(), i + 1);
          const list = events.filter((e) => new Date(e.startsAt).toDateString() === d.toDateString());
          return (
            <div key={i} className={"mv-cell" + (d.toDateString() === now.toDateString() ? " today" : "")}>
              <b>{i + 1}</b>
              {list.slice(0, 2).map((e) => <button key={e.id} type="button" className="mv-ev" style={{ ["--h" as string]: hueFor(e.host) }} onClick={() => onOpen(e)} title={e.title}>{e.title}</button>)}
              {list.length > 2 && <span className="mv-more">+{list.length - 2} more</span>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Your week: what you are hosting or going to, next to your classes. */
export function MyAgenda({ events, classes, onOpen }: { events: CampusEvent[]; classes: ClassSlot[]; onOpen: Open }) {
  const [anchor, setAnchor] = useState(() => new Date());
  const [pick, setPick] = useState<string | null>(null);
  const week = weekOf(anchor);
  const mine = events.filter((e) => e.status === "published" && (e.mineHost || e.mine === "going" || e.mine === "interested"));
  const itemsOn = (d: Date) => [
    ...mine.filter((e) => new Date(e.startsAt).toDateString() === d.toDateString()).map((e) => ({ at: new Date(e.startsAt).getHours() * 60 + new Date(e.startsAt).getMinutes(), e, c: null as ClassSlot | null })),
    ...classesOn(classes, d).map((c) => ({ at: Number(c.start.slice(0, 2)) * 60 + Number(c.start.slice(3)), e: null as CampusEvent | null, c })),
  ].sort((a, b) => a.at - b.at);
  const shift = (n: number) => { const d = new Date(anchor); d.setDate(d.getDate() + n * 7); setAnchor(d); setPick(null); };
  const shownDays = week.filter((d) => (!pick || d.toDateString() === pick) && itemsOn(d).length > 0);
  const range = `${week[0].toLocaleDateString(undefined, { month: "short", day: "numeric" })} to ${week[6].toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  return (
    <section className="ev-agendaweek" aria-label="My campus agenda">
      <header><h2>My campus agenda</h2><span><button type="button" aria-label="Previous week" onClick={() => shift(-1)}><ChevronLeft size={16} aria-hidden="true" /></button><small>{range}</small><button type="button" aria-label="Next week" onClick={() => shift(1)}><ChevronRight size={16} aria-hidden="true" /></button></span></header>
      <div className="aw-strip" role="group" aria-label="Days this week">
        {week.map((d) => {
          const k = d.toDateString(), n = itemsOn(d).length;
          return (
            <button key={k} type="button" className={"aw-day" + (pick === k ? " on" : "") + (k === new Date().toDateString() ? " today" : "")} aria-pressed={pick === k} onClick={() => setPick(pick === k ? null : k)} aria-label={`${d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${n} on your agenda`}>
              <span>{d.toLocaleDateString(undefined, { weekday: "short" })}</span><b>{d.getDate()}</b><i className={n ? "dot" : ""} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      {shownDays.length === 0 ? <p className="rows-empty"><b>Nothing on your agenda.</b> Join an event from Discover and it shows up here, next to your classes.</p>
        : shownDays.map((d) => (
          <div key={d.toDateString()} className="aw-group">
            <h3>{d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }).toUpperCase()}</h3>
            <ul>
              {itemsOn(d).map(({ e, c }) => e ? (
                <li key={e.id}>
                  <button type="button" className={"aw-item " + (e.mineHost ? "host" : e.mine === "going" ? "going" : "maybe")} onClick={() => onOpen(e)}>
                    <time>{hour(e.startsAt)}</time><i aria-hidden="true" />
                    <span><b>{e.title}</b><small>{e.place || hostedBy(e)}</small></span>
                    <em>{e.mineHost ? "Hosting" : e.mine === "going" ? "Going" : "Interested"}</em>
                  </button>
                </li>
              ) : c && (
                <li key={c.id}><div className="aw-item class"><time>{clockLabel(c.start).replace(":00", "")}</time><i aria-hidden="true" /><span><b>{c.name}</b><small>{c.place || "Class"}</small></span><em>Class</em></div></li>
              ))}
            </ul>
          </div>
        ))}
    </section>
  );
}
