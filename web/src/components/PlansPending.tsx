import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useHang, type Hangout } from "../lib/hangouts";
import { useTimePolls } from "../lib/timePolls";
import { pendingPlans, type Pending } from "../lib/pending";
import { clock, dayWord } from "../lib/dayWords";
import { PlanRow, useClashWith } from "./PlansWaiting";

const names = (list: string[]) => (list.length > 3 ? `${list.length} people` : list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0]);

/** Every plan that is not settled yet, in one line at the top of Plans that opens: the ones waiting on you first. */
export default function PlansPending() {
  const { groups, hangouts } = useHang();
  const { polls } = useTimePolls();
  const clashWith = useClashWith();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const { yours, others } = pendingPlans(hangouts, groups, polls, Date.now());
  if (!yours.length && !others.length) return null;
  const groupName = (id?: string) => groups.find((g) => g.id === id)?.name ?? "";
  const chat = (id?: string) => nav("/app/chats?tab=groups", { state: { group: id } });

  const row = (p: Pending) => {
    if (p.hangout && !p.waiting.length) { const h: Hangout = p.hangout; return <PlanRow key={h.id} h={h} group={groupName(h.groupId)} clash={clashWith(h)} />; }
    const item = p.hangout ?? p.poll!;
    const d = new Date(p.at);
    const state = !p.poll ? `Waiting for ${names(p.waiting)}` : !p.poll.mine ? "Vote on a time" : p.waiting.length ? `Waiting for ${names(p.waiting)} to vote` : "Everyone voted. Lock a time in";
    return (
      <li key={item.id} className={"pw-row" + (item.groupId ? " row-open" : "")}>
        <div className="pw-when"><b>{dayWord(d)}</b><span>{p.poll ? `${p.poll.options.length} times` : clock(d)}</span></div>
        <div className="pw-what">
          <h3>{item.groupId ? <button type="button" className="row-go" onClick={() => chat(item.groupId)}>{item.title}</button> : item.title}</h3>
          <p>{[state, groupName(item.groupId)].filter(Boolean).join(" · ")}</p>
        </div>
        {item.groupId && <div className="pw-ans"><button type="button" className="btn" onClick={() => chat(item.groupId)}>{p.poll && !p.poll.mine ? "Vote" : "Open chat"}</button></div>}
      </li>
    );
  };
  // One quiet line, so the calendar stays at the top; the rows say for themselves what is needed.
  const line = [yours.length ? `${yours.length} ${yours.length === 1 ? "needs" : "need"} your answer` : "", others.length ? `${others.length} waiting on others` : ""].filter(Boolean).join(" · ");

  return (
    <section className="pw pp" aria-label="Pending plans">
      <button type="button" className="pp-line" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {yours.length > 0 && <i aria-hidden="true" />}{line}<ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && <ul className="pw-list">{[...yours, ...others].map(row)}</ul>}
    </section>
  );
}
