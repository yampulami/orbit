import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useHang, type Hangout } from "../lib/hangouts";
import { useTimePolls } from "../lib/timePolls";
import { pendingPlans, type Pending } from "../lib/pending";
import { clock, dayWord } from "../lib/dayWords";
import { PlanRow, useClashWith } from "./PlansWaiting";

const FEW = 2;
const names = (list: string[]) => (list.length > 3 ? `${list.length} people` : list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0]);

/** Every plan that is not settled yet, at the top of Plans: the ones waiting on you, then the ones you made that are waiting on others. */
export default function PlansPending() {
  const { groups, hangouts } = useHang();
  const { polls } = useTimePolls();
  const clashWith = useClashWith();
  const nav = useNavigate();
  const [all, setAll] = useState(false);
  const { yours, others } = pendingPlans(hangouts, groups, polls, Date.now());
  const total = yours.length + others.length;
  if (!total) return null;
  const groupName = (id?: string) => groups.find((g) => g.id === id)?.name ?? "";
  const chat = (id?: string) => nav("/app/chats?tab=groups", { state: { group: id } });

  const row = (p: Pending) => {
    if (p.hangout && !p.waiting.length) { const h: Hangout = p.hangout; return <PlanRow key={h.id} h={h} group={groupName(h.groupId)} clash={clashWith(h)} />; }
    const item = p.hangout ?? p.poll!;
    const d = new Date(p.at);
    const state = !p.poll ? `Waiting for ${names(p.waiting)}` : !p.poll.mine ? "Vote on a time" : p.waiting.length ? `Waiting for ${names(p.waiting)} to vote` : "Everyone voted. Lock a time in";
    return (
      <li key={item.id} className="pw-row">
        <div className="pw-when"><b>{dayWord(d)}</b><span>{p.poll ? `${p.poll.options.length} times` : clock(d)}</span></div>
        <div className={"pw-what" + (item.groupId ? " pw-open" : "")} onClick={item.groupId ? () => chat(item.groupId) : undefined}>
          <h3>{item.groupId ? <button type="button">{item.title}</button> : item.title}</h3>
          <p>{[state, groupName(item.groupId)].filter(Boolean).join(" · ")}</p>
        </div>
        {item.groupId && <div className="pw-ans"><button type="button" className="btn" onClick={() => chat(item.groupId)}>{p.poll && !p.poll.mine ? "Vote" : "Open chat"}</button></div>}
      </li>
    );
  };
  const section = (title: string, list: Pending[]) => list.length > 0 && (
    <>
      <h2 className="pw-h">{title}</h2>
      <ul className="pw-list">{(all ? list : list.slice(0, FEW)).map(row)}</ul>
    </>
  );

  return (
    <section className="pw pp" aria-label="Pending plans">
      {section("Needs your answer", yours)}
      {section("Waiting on others", others)}
      {(yours.length > FEW || others.length > FEW) && <button type="button" className="pw-cancel" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? "Show fewer" : `Show all ${total}`}</button>}
    </section>
  );
}
