import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { hangActions, isVisible, useHang, YOU, type Hangout } from "../lib/hangouts";
import { useMyBusy } from "../lib/useMyBusy";
import { clashesWith, PLAN_MINUTES } from "../lib/myBusy";
import { undo } from "../lib/undo";
import { clock, dayWord } from "../lib/dayWords";
import { useLeadPlan } from "../lib/leadPlan";

const HOUR = 3600000;

export function PlanRow({ h, group, clash }: { h: Hangout; group: string; clash: string }) {
  const d = new Date(h.when);
  const nav = useNavigate();
  // Pressing the plan opens the chat it was made in. A campus-wide one with no group of yours has none.
  const open = group && h.groupId ? () => nav("/app/chats?tab=groups", { state: { group: h.groupId } }) : undefined;
  const yes = Object.values(h.rsvps).filter((a) => a === "yes").length;
  const answer = (a: "yes" | "no") => {
    hangActions.setRsvp(h.id, a);
    undo.show(a === "yes" ? `You’re in for “${h.title}”` : `You said you can’t make “${h.title}”`, { onUndo: () => hangActions.setRsvp(h.id, null), commit: () => {} });
  };
  return (
    <li className={"pw-row" + (open ? " row-open" : "")}>
      <div className="pw-when"><b>{dayWord(d)}</b><span>{clock(d)}</span></div>
      <div className="pw-what">
        <h3>{open ? <button type="button" className="row-go" onClick={open}>{h.title}</button> : h.title}</h3>
        <p>{[h.by === YOU ? "You planned this" : `${h.by} planned this`, h.place, group, yes > 0 ? `${yes} going` : ""].filter(Boolean).join(" · ")}</p>
        {clash && <p className="pw-clash">Overlaps {clash}</p>}
      </div>
      <div className="pw-ans" role="group" aria-label={`Are you going to ${h.title}?`}>
        <button type="button" className="btn primary" onClick={() => answer("yes")}>I’m in</button>
        <button type="button" className="btn" onClick={() => answer("no")}>Can’t</button>
      </div>
    </li>
  );
}

/** A plan that lands on something you already have says so before you answer. */
export function useClashWith() {
  const { input } = useMyBusy(new Date());
  return (h: Hangout) => {
    const c = clashesWith(input, new Date(h.when), h.len ?? PLAN_MINUTES).find((i) => !(i.kind === "hangout" && i.label === h.title && i.start.getTime() === new Date(h.when).getTime()));
    return c ? `${c.label} at ${clock(c.start)}` : "";
  };
}

/** Plans your friends made that are waiting on your answer. Nothing shows when nothing needs you, and a plan you already answered is never repeated here
 *  (the "Now" header above already says what is next). */
export default function PlansWaiting() {
  const { groups, hangouts } = useHang();
  const clashWith = useClashWith();
  const [all, setAll] = useState(false);
  const lead = useLeadPlan();
  const asking = hangouts
    .filter((h) => h.id !== lead).filter((h) => isVisible(h, groups) && !h.canceled && new Date(h.when).getTime() > Date.now() - 3 * HOUR && !h.rsvps[YOU])
    .sort((a, b) => a.when.localeCompare(b.when));
  if (asking.length === 0) return null;
  // One plan shows itself; several fold into a single line that opens the list.
  const folded = asking.length > 1 && !all;
  const shown = folded ? [] : asking;
  const groupName = (h: Hangout) => groups.find((g) => g.id === h.groupId)?.name ?? "";
  return (
    <section className="pw" aria-label="Hangouts">
      {asking.length > 1 ? (
        <h2 className="pw-h"><button type="button" className="pw-fold" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {asking.length} plans from friends need your answer
          <ChevronDown size={18} aria-hidden="true" style={{ transform: all ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
        </button></h2>
      ) : <h2 className="pw-h">A plan from a friend needs your answer</h2>}
      {shown.length > 0 && <ul className="pw-list">{shown.map((h) => <PlanRow key={h.id} h={h} group={groupName(h)} clash={clashWith(h)} />)}</ul>}
      {!folded && <p className="pw-note">The people in each plan see your answer.</p>}
    </section>
  );
}
