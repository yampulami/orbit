import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, MapPin, Sparkles } from "lucide-react";
import { type CampusEvent } from "../lib/campusEvents";
import { eventTimes } from "./EventCard";
import { dayLabel } from "../lib/look";

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];

/** The quiet column beside the events: a month at a glance, what you are going to next, and a way to ask Orbit. */
export default function CampusSide({ events, day, onDay }: { events: CampusEvent[]; day: string | null; onDay: (key: string | null) => void }) {
  const now = new Date();
  const [shown, setShown] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const first = (shown.getDay() + 6) % 7;
  const days = new Date(shown.getFullYear(), shown.getMonth() + 1, 0).getDate();
  const busy = new Set(events.filter((e) => !e.canceled).map((e) => new Date(e.startsAt).toDateString()));
  const live = events.filter((e) => !e.canceled && new Date(e.endsAt ?? e.startsAt).getTime() > now.getTime());
  const next = live.find((e) => e.mine === "going" || e.mineHost);

  return (
    <aside className="cside" aria-label="Your campus">
      <section className="cs-block" aria-label="Calendar">
        <header className="cs-cal-head">
          <strong>{shown.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</strong>
          <span>
            <button type="button" aria-label="Previous month" onClick={() => setShown(new Date(shown.getFullYear(), shown.getMonth() - 1, 1))}><ChevronLeft size={16} aria-hidden="true" /></button>
            <button type="button" aria-label="Next month" onClick={() => setShown(new Date(shown.getFullYear(), shown.getMonth() + 1, 1))}><ChevronRight size={16} aria-hidden="true" /></button>
          </span>
        </header>
        <div className="cs-grid" role="grid">
          {WEEK.map((w, i) => <span key={i} className="cs-dow" aria-hidden="true">{w}</span>)}
          {Array.from({ length: first }, (_, i) => <span key={"b" + i} />)}
          {Array.from({ length: days }, (_, i) => {
            const d = new Date(shown.getFullYear(), shown.getMonth(), i + 1);
            const key = d.toDateString();
            const has = busy.has(key);
            return (
              <button key={i} type="button" className={"cs-day" + (key === now.toDateString() ? " today" : "") + (has ? " has" : "")} aria-pressed={day === key} aria-label={`${d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}${has ? ", has events" : ""}`} disabled={!has} onClick={() => onDay(day === key ? null : key)}>{i + 1}</button>
            );
          })}
        </div>
        {day && <button type="button" className="link-btn cs-clear" onClick={() => onDay(null)}>Show every day</button>}
      </section>

      <section className="cs-block" aria-label="Your next event">
        <h2>Your next event</h2>
        {next ? (
          <div className="cs-next">
            <strong>{next.title}</strong>
            <span>{dayLabel(next.startsAt, now)} · {eventTimes(next)}</span>
            {next.place && <Link to="/app/campus?tab=map" className="cs-place"><MapPin size={13} aria-hidden="true" /> {next.place}</Link>}
          </div>
        ) : <p className="muted">Say you are going to something and it shows up here.</p>}
      </section>

      <section className="cs-block cs-assist" aria-label="Ask Orbit">
        <h2><Sparkles size={15} aria-hidden="true" /> Ask Orbit</h2>
        <p className="muted">Find something to do on campus.</p>
        <ul>
          {["What’s happening after my last class?", "Find events related to my interests", "What are my clubs doing this week?", "Where is my next event?"].map((q) => (
            <li key={q}><button type="button" onClick={() => window.dispatchEvent(new CustomEvent("orbit-assistant-open", { detail: { prompt: q } }))}>{q}<ChevronRight size={14} aria-hidden="true" /></button></li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
