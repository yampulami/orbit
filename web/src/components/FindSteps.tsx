import { useState } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { useClasses } from "../lib/classes";
import { friendActions, useFriends, useFriendsLoaded } from "../lib/friends";
import { availabilityActions, useSharing } from "../lib/availability";
import { supabase } from "../lib/supabase";
import { haptic } from "../lib/haptics";
import { findSteps, type StepId } from "../lib/findSteps";

const hiddenKey = (me: string) => `orbit-find-steps-hidden:${me}`;

/** Where a student stands on the way to finding a time with friends. `show` stays false until we know, so the card never flashes at someone who is done. */
export function useFindSetup(me: string) {
  const classes = useClasses();
  const { friends, incoming, outgoing } = useFriends();
  const loaded = useFriendsLoaded();
  const sharing = useSharing();
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(hiddenKey(me)) === "1"; } catch { return false; } });
  const steps = findSteps({ classes: classes.length, friends: friends.length, sharing: sharing.on, canShare: !!supabase && !sharing.missing });
  const ready = loaded && (!supabase || sharing.ready);
  const hide = () => { setHidden(true); try { localStorage.setItem(hiddenKey(me), "1"); } catch { /* storage unavailable */ } };
  return { show: ready && !hidden && steps.some((s) => !s.done), steps, classes, friends, incoming, outgoing, hide };
}

const first = (n: string) => n.split(" ")[0];

/** The first thing a new student sees: what Orbit is for, and the steps that get them there. It goes away by itself once they are done. */
export default function FindSteps({ setup, ask }: { setup: ReturnType<typeof useFindSetup>; /** Offer the assistant here, on a page where nothing else does. */ ask?: boolean }) {
  const { steps, classes, friends, incoming, outgoing, hide } = setup;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const next = steps.find((s) => !s.done)?.id;
  const cls = (id: StepId) => "btn sm" + (next === id ? " primary" : "");

  async function share() {
    setBusy(true); setError(""); haptic("select");
    const problem = await availabilityActions.setSharing(true, classes);
    setBusy(false);
    if (problem) setError(problem);
  }

  const text: Record<StepId, { title: string; hint: string; done: string }> = {
    classes: { title: "Add your classes", hint: "So Orbit knows when you are busy.", done: `${classes.length} ${classes.length === 1 ? "class" : "classes"} added` },
    friend: {
      title: "Add a friend",
      hint: incoming.length ? `${first(incoming[0].from.name)} wants to be your friend.` : outgoing.length ? `Waiting for ${first(outgoing[0].to.name)} to accept.` : "Find them by username.",
      done: `${friends.length} ${friends.length === 1 ? "friend" : "friends"}`,
    },
    share: { title: "Share when you are free", hint: "Friends see only when you are busy, never why.", done: "Sharing is on" },
  };

  return (
    <section className="fs" aria-labelledby="fs-h">
      <h2 id="fs-h" className="fs-head">Find when you and your friends are free</h2>
      <p className="fs-sub">Orbit lines up your schedules and suggests a time that works.</p>
      <ol className="fs-steps">
        {steps.map((s, n) => (
          <li key={s.id} data-done={s.done ? "" : undefined} data-next={next === s.id ? "" : undefined}>
            <span className="fs-num" aria-hidden="true">{s.done ? <Check size={14} /> : n + 1}</span>
            <span className="fs-t"><b>{text[s.id].title}</b><small>{s.done ? text[s.id].done : text[s.id].hint}</small></span>
            {!s.done && s.id === "classes" && <Link className={cls("classes")} to="/app/plans?classes=1">Add classes</Link>}
            {!s.done && s.id === "friend" && (incoming.length
              ? <button type="button" className={cls("friend")} onClick={async () => friendActions.tell(await friendActions.accept(incoming[0].id), "Could not accept")}>Accept {first(incoming[0].from.name)}</button>
              : <Link className={cls("friend")} to="/app/chats?tab=groups" state={{ friends: true }}>Add a friend</Link>)}
            {!s.done && s.id === "share" && <button type="button" className={cls("share")} disabled={busy} onClick={() => void share()}>{busy ? "Turning on…" : "Turn on"}</button>}
          </li>
        ))}
      </ol>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="fs-foot">
        {ask && <button type="button" className="link-btn" onClick={() => window.dispatchEvent(new CustomEvent("orbit-assistant-open"))}>Ask Orbit</button>}
        <button type="button" className="link-btn" onClick={hide}>Hide this</button>
      </p>
    </section>
  );
}
