import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, CalendarDays, ChevronRight, Clock, Mail, MapPin, Sparkles, Users } from "lucide-react";
import RemindersPanel from "./RemindersPanel";
import PinButton from "./PinButton";
import { describe } from "./PlanGrid";
import { hangActions, useHang } from "../lib/hangouts";
import { reminderActions, useReminders, fromYmd } from "../lib/reminders";
import { useSpace } from "../lib/roommates";
import { useTimePolls } from "../lib/timePolls";
import { pendingPlans } from "../lib/pending";
import { buildUpcoming } from "../lib/upcoming";
import { usePins } from "../lib/pins";
import { overdue, type Item } from "../lib/planItems";
import { timeLabel } from "../lib/freeTime";
import { clock, dayWord } from "../lib/dayWords";

function Answer({ id, title }: { id: string; title: string }) {
  return (
    <div className="pi-act" role="group" aria-label={`Are you going to ${title}?`}>
      <button type="button" onClick={() => hangActions.setRsvp(id, "yes")}>I’m in</button>
      <button type="button" onClick={() => hangActions.setRsvp(id, "no")}>Can’t</button>
    </div>
  );
}

/** The right column: what is on the picked day, what is waiting on you from any day, and what comes next. */
export default function PlanInspector({ at, list, onOpen, onNew, onDayView }: { at: Date; list: Item[]; onOpen: (i: Item) => void; onNew: () => void; onDayView: () => void }) {
  const { groups, hangouts } = useHang();
  const reminders = useReminders();
  const space = useSpace();
  const { polls } = useTimePolls();
  const pins = usePins();
  const nav = useNavigate();
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<"invites" | "late" | "others" | "next" | null>(null);

  const now = new Date();
  const away = Math.round((new Date(at.toDateString()).getTime() - new Date(now.toDateString()).getTime()) / 864e5);
  const pending = pendingPlans(hangouts, groups, polls, now.getTime());
  const late = overdue(reminders, now);
  const chat = (id?: string) => nav("/app/chats?tab=groups", { state: { group: id } });

  const isPinned = (kind: string, id: string) => pins.some((p) => p.kind === kind && p.id === id);
  const next = buildUpcoming({ now, groups, hangouts, tasks: space?.tasks ?? [], reminders })
    .filter((u) => u.tag !== "overdue" && u.tag !== "answer")
    .map((u) => ({ ...u, raw: u.reminderId ?? u.id.replace(/^[a-z]-/, "") }))
    .sort((a, b) => Number(isPinned(b.kind, b.raw)) - Number(isPinned(a.kind, a.raw)))
    .slice(0, 3);

  /** One line that says how many, and opens to show them. */
  const row = (id: NonNullable<typeof open>, icon: ReactNode, text: string, body: ReactNode, hot = true) => (
    <li>
      <button type="button" className={"pi-sum" + (hot ? " hot" : "")} aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>{icon}<span>{text}</span><ChevronRight size={16} aria-hidden="true" /></button>
      {open === id && <ul className="pi-todo">{body}</ul>}
    </li>
  );
  const n = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

  return (
    <aside className="pi" aria-label="Selected day">
      <header>
        <div>
          <h2>{at.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</h2>
          <p>{away === 0 ? "Today" : away === 1 ? "Tomorrow" : "Selected day"}</p>
        </div>
        <button type="button" className="pi-icon" aria-label="Ask Orbit" title="Ask Orbit" onClick={() => window.dispatchEvent(new CustomEvent("orbit-assistant-open"))}><Sparkles size={16} aria-hidden="true" /></button>
        <button type="button" className="pi-icon" aria-label="See this day on its own" title="Day view" onClick={onDayView}><CalendarDays size={16} aria-hidden="true" /></button>
      </header>

      {list.length > 0 ? (
        <ul className="pi-day">
          {list.map((i) => (
            <li key={i.key} className={`s-${i.source}` + (i.done ? " off" : "") + (i.answer === "pending" ? " pending" : "")}>
              <button type="button" className="pi-row" aria-label={describe(i)} onClick={() => onOpen(i)}>
                <small>{i.start === undefined ? "All day" : timeLabel(i.start)}{i.answer === "pending" ? " · Invitation" : ""}</small>
                <b>{i.title}</b>
                {i.place && <span><MapPin size={13} aria-hidden="true" />{i.place}</span>}
              </button>
              {i.answer === "pending" && away >= 0 && <Answer id={i.id} title={i.title} />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="pi-empty">Nothing on this day. {away >= 0 && <button type="button" className="link-btn" onClick={onNew}>Make a plan</button>}</p>
      )}

      <section aria-label="Needs attention">
        <h3>Needs attention</h3>
        {pending.yours.length + late.length + pending.others.length === 0 && <p className="pi-empty">Nothing is waiting on you.</p>}
        <ul className="pi-sums">
          {pending.yours.length > 0 && row("invites", <Mail size={17} aria-hidden="true" />, n(pending.yours.length, "invitation"), pending.yours.map((p) => {
            const item = p.hangout ?? p.poll!;
            const d = new Date(p.at);
            return (
              <li key={item.id}>
                <b>{item.title}</b>
                <span>{p.poll ? "Vote on a time" : `${dayWord(d)}, ${clock(d)}`}</span>
                {p.hangout ? <Answer id={p.hangout.id} title={p.hangout.title} /> : <div className="pi-act"><button type="button" onClick={() => chat(item.groupId)}>Vote</button></div>}
              </li>
            );
          }))}
          {late.length > 0 && row("late", <Bell size={17} aria-hidden="true" />, n(late.length, "overdue reminder"), late.map((r) => (
            <li key={r.id}>
              <b>{r.title}</b>
              <span>Was due {fromYmd(r.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
              <div className="pi-act">
                <button type="button" aria-label={`Mark done: ${r.title}`} onClick={() => reminderActions.setDone(r.id, true)}>Done</button>
                <button type="button" aria-label={`Snooze one hour: ${r.title}`} onClick={() => reminderActions.snooze(r.id, 60)}>Snooze 1 hour</button>
              </div>
            </li>
          )))}
          {pending.others.length > 0 && row("others", <Clock size={17} aria-hidden="true" />, `${pending.others.length} waiting on others`, pending.others.map((p) => {
            const item = p.hangout ?? p.poll!;
            return <li key={item.id}><b>{item.title}</b><span>{p.waiting.length ? `Waiting for ${p.waiting.length > 2 ? `${p.waiting.length} people` : p.waiting.join(" and ")}` : "Everyone voted"}</span>{item.groupId && <div className="pi-act"><button type="button" onClick={() => chat(item.groupId)}>Open chat</button></div>}</li>;
          }), false)}
          {next.length > 0 && row("next", <CalendarDays size={17} aria-hidden="true" />, "Next up", next.map((u) => (
            <li key={u.id} className="pi-next">
              <button type="button" className="pi-row" onClick={() => nav(u.to, { state: u.state })}><b>{u.title}</b><span>{u.sub}</span></button>
              {u.kind !== "class" && <PinButton kind={u.kind} id={u.raw} title={u.title} />}
            </li>
          )), false)}
        </ul>
      </section>

      <section aria-label="Quick add" className="pi-quick">
        <h3>Quick add</h3>
        <button type="button" className="pc-btn" aria-expanded={adding} onClick={() => setAdding((v) => !v)}><Bell size={16} aria-hidden="true" />+ Reminder</button>
        <Link className="pc-btn" to="/app/plans?tab=free"><Users size={16} aria-hidden="true" />Find a time</Link>
      </section>
      {adding && <RemindersPanel day={at.toDateString()} />}
    </aside>
  );
}
