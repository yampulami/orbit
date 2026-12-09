import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check } from "lucide-react";
import PinButton from "./PinButton";
import { useHang } from "../lib/hangouts";
import { reminderActions, useReminders } from "../lib/reminders";
import { useSpace } from "../lib/roommates";
import { useTimePolls } from "../lib/timePolls";
import { pendingPlans } from "../lib/pending";
import { comingUp, type Coming } from "../lib/comingUp";

const FEW = 8;

/** Everything ahead that does not need an answer, in one list by day: your plans, votes you sent, reminders and chores.
 *  Classes and events show when you pick a day. */
export default function ComingUp() {
  const { groups, hangouts } = useHang();
  const { polls } = useTimePolls();
  const reminders = useReminders();
  const space = useSpace();
  const nav = useNavigate();
  const [all, setAll] = useState(false);
  const now = new Date();
  const { others } = pendingPlans(hangouts, groups, polls, now.getTime());
  const { days, total } = comingUp({ now, groups, hangouts, tasks: space?.tasks ?? [], reminders, others, limit: all ? Infinity : FEW });

  const row = (it: Coming) => (
    <li key={it.id} className="pw-row">
      <div className="pw-when"><b>{it.time}</b></div>
      <div className="pw-what pw-open" onClick={() => nav(it.to, { state: it.state })}>
        <h3><button type="button">{it.title}</button></h3>
        {it.sub && <p>{it.sub}</p>}
      </div>
      <div className="pw-ans">
        {it.pin && <PinButton kind={it.pin.kind} id={it.pin.id} title={it.title} />}
        {it.reminderId && <button type="button" className="check" role="checkbox" aria-checked={false} aria-label={`Mark done: ${it.title}`} onClick={() => reminderActions.setDone(it.reminderId!, true)}><Check size={14} strokeWidth={2.4} aria-hidden="true" /></button>}
      </div>
    </li>
  );

  return (
    <section className="pw pp cu" aria-label="Coming up">
      <h2 className="pw-h">Coming up</h2>
      {total === 0 && <p className="muted">Nothing coming up. <Link to="/app/plans?tab=free">Find a time with friends</Link></p>}
      {days.map((d) => (
        <div key={d.label}>
          <h3 className="cu-day">{d.label}</h3>
          <ul className="pw-list">{d.items.map(row)}</ul>
        </div>
      ))}
      {total > FEW && <button type="button" className="pw-cancel" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? "Show fewer" : `Show all ${total}`}</button>}
    </section>
  );
}
