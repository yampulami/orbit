import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Sparkles } from "lucide-react";
import RemindersPanel from "./RemindersPanel";
import PinButton from "./PinButton";
import { SOURCE_ICON, describe } from "./PlanGrid";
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
export default function PlanInspector({ at, list, onOpen, onNew }: { at: Date; list: Item[]; onOpen: (i: Item) => void; onNew: () => void }) {
  const { groups, hangouts } = useHang();
  const reminders = useReminders();
  const space = useSpace();
  const { polls } = useTimePolls();
  const pins = usePins();
  const nav = useNavigate();
  const [adding, setAdding] = useState(false);
  const [all, setAll] = useState(false);
  const [others, setOthers] = useState(false);

  const now = new Date();
  const away = Math.round((new Date(at.toDateString()).getTime() - new Date(now.toDateString()).getTime()) / 864e5);
  const pending = pendingPlans(hangouts, groups, polls, now.getTime());
  const late = overdue(reminders, now);
  const waiting = pending.yours.length + late.length;
  const room = all ? 99 : 3;
  const chat = (id?: string) => nav("/app/chats?tab=groups", { state: { group: id } });

  const isPinned = (kind: string, id: string) => pins.some((p) => p.kind === kind && p.id === id);
  const next = buildUpcoming({ now, groups, hangouts, tasks: space?.tasks ?? [], reminders })
    .filter((u) => u.tag !== "overdue" && u.tag !== "answer")
    .map((u) => ({ ...u, raw: u.reminderId ?? u.id.replace(/^[a-z]-/, "") }))
    .sort((a, b) => Number(isPinned(b.kind, b.raw)) - Number(isPinned(a.kind, a.raw)))
    .slice(0, 3);

  return (
    <aside className="pi" aria-label="Selected day">
      <header>
        <div>
          <h2>{at.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</h2>
          <p>{away === 0 ? "Today" : away === 1 ? "Tomorrow" : away === -1 ? "Yesterday" : away < 0 ? "Past" : `In ${away} days`}</p>
        </div>
        <button type="button" className="pi-ask" onClick={() => window.dispatchEvent(new CustomEvent("orbit-assistant-open"))}><Sparkles size={14} aria-hidden="true" />Ask Orbit</button>
      </header>

      {list.length > 0 && (
        <ul className="pi-day">
          {list.map((i) => {
            const Icon = SOURCE_ICON[i.source];
            return (
              <li key={i.key} className={`s-${i.source}` + (i.done ? " off" : "")}>
                <button type="button" className="pi-row" aria-label={describe(i)} onClick={() => onOpen(i)}>
                  <small>{i.start === undefined ? "All day" : timeLabel(i.start)}</small>
                  <b><Icon size={13} aria-hidden="true" />{i.title}</b>
                  {i.place && <span>{i.place}</span>}
                </button>
                {i.answer === "pending" && away >= 0 && <Answer id={i.id} title={i.title} />}
              </li>
            );
          })}
        </ul>
      )}
      {!list.some((i) => i.source === "plan") && (
        <p className="pi-empty">No plans this day. {away >= 0 && <button type="button" className="link-btn" onClick={onNew}>Make one</button>}</p>
      )}

      <section aria-label="Needs attention">
        <h3>Needs attention{waiting > 0 && <i>{waiting}</i>}</h3>
        {waiting === 0 && <p className="pi-empty">Nothing is waiting on you.</p>}
        <ul className="pi-todo">
          {pending.yours.slice(0, room).map((p) => {
            const item = p.hangout ?? p.poll!;
            const d = new Date(p.at);
            return (
              <li key={item.id}>
                <b>{item.title}</b>
                <span>{p.poll ? "Vote on a time" : `Invitation · ${dayWord(d)}, ${clock(d)}`}</span>
                {p.hangout ? <Answer id={p.hangout.id} title={p.hangout.title} /> : <div className="pi-act"><button type="button" onClick={() => chat(item.groupId)}>Vote</button></div>}
              </li>
            );
          })}
          {late.slice(0, room).map((r) => (
            <li key={r.id}>
              <b>{r.title}</b>
              <span className="pi-late">Overdue · was due {fromYmd(r.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
              <div className="pi-act">
                <button type="button" aria-label={`Mark done: ${r.title}`} onClick={() => reminderActions.setDone(r.id, true)}>Done</button>
                <button type="button" aria-label={`Snooze one hour: ${r.title}`} onClick={() => reminderActions.snooze(r.id, 60)}>Snooze 1 hour</button>
              </div>
            </li>
          ))}
        </ul>
        {(pending.yours.length > 3 || late.length > 3) && <button type="button" className="link-btn pi-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? "Show fewer" : "Show all"}</button>}
        {pending.others.length > 0 && (
          <>
            <button type="button" className="link-btn pi-more" aria-expanded={others} onClick={() => setOthers((v) => !v)}>{pending.others.length} waiting on others</button>
            {others && (
              <ul className="pi-todo">
                {pending.others.map((p) => {
                  const item = p.hangout ?? p.poll!;
                  return <li key={item.id}><b>{item.title}</b><span>{p.waiting.length ? `Waiting for ${p.waiting.length > 2 ? `${p.waiting.length} people` : p.waiting.join(" and ")}` : "Everyone voted"}</span>{item.groupId && <div className="pi-act"><button type="button" onClick={() => chat(item.groupId)}>Open chat</button></div>}</li>;
                })}
              </ul>
            )}
          </>
        )}
      </section>

      {next.length > 0 && (
        <section aria-label="Next up">
          <h3>Next up</h3>
          <ul className="pi-next">
            {next.map((u) => (
              <li key={u.id}>
                <button type="button" className="pi-row" onClick={() => nav(u.to, { state: u.state })}><b>{u.title}</b><span>{u.sub}</span></button>
                {u.kind !== "class" && <PinButton kind={u.kind} id={u.raw} title={u.title} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="pi-quick">
        <button type="button" className="btn sm" aria-expanded={adding} onClick={() => setAdding((v) => !v)}><Plus size={14} aria-hidden="true" />Reminder</button>
        <Link className="btn sm" to="/app/plans?tab=free">Find a time</Link>
      </div>
      {adding && <RemindersPanel day={at.toDateString()} />}
    </aside>
  );
}
