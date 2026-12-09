import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useHang, type Hangout } from "../lib/hangouts";
import { useTimePolls } from "../lib/timePolls";
import { pendingPlans, type Pending } from "../lib/pending";
import { dayWord } from "../lib/dayWords";
import { PlanRow, useClashWith } from "./PlansWaiting";

const FEW = 3;

/** What is waiting on you, at the top of Plans: plans to answer and times to vote on. */
export default function PlansPending() {
  const { groups, hangouts } = useHang();
  const { polls } = useTimePolls();
  const clashWith = useClashWith();
  const nav = useNavigate();
  const [all, setAll] = useState(false);
  const { yours } = pendingPlans(hangouts, groups, polls, Date.now());
  if (!yours.length) return null;
  const groupName = (id?: string) => groups.find((g) => g.id === id)?.name ?? "";
  const chat = (id: string) => nav("/app/chats?tab=groups", { state: { group: id } });

  const row = (p: Pending) => {
    if (p.hangout) { const h: Hangout = p.hangout; return <PlanRow key={h.id} h={h} group={groupName(h.groupId)} clash={clashWith(h)} />; }
    const vote = p.poll!;
    return (
      <li key={vote.id} className="pw-row">
        <div className="pw-when"><b>{dayWord(new Date(p.at))}</b><span>{vote.options.length} times</span></div>
        <div className="pw-what pw-open" onClick={() => chat(vote.groupId)}>
          <h3><button type="button">{vote.title}</button></h3>
          <p>{["Vote on a time", groupName(vote.groupId)].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="pw-ans"><button type="button" className="btn" onClick={() => chat(vote.groupId)}>Vote</button></div>
      </li>
    );
  };

  return (
    <section className="pw pp" aria-label="Needs your answer">
      <h2 className="pw-h">Needs your answer</h2>
      <ul className="pw-list">{(all ? yours : yours.slice(0, FEW)).map(row)}</ul>
      {yours.length > FEW && <button type="button" className="pw-cancel" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? "Show fewer" : `Show all ${yours.length}`}</button>}
    </section>
  );
}
