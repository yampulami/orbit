import { useState } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import Avatar from "./Avatar";
import { useAuth } from "../lib/auth";
import { useFriends } from "../lib/friends";
import { INTENTS, usePresence, type Intent } from "../lib/presence";
import { haptic } from "../lib/haptics";

const LENGTHS = [15, 30, 60];
const label = (i: Intent) => INTENTS.find((x) => x.id === i)?.label ?? "Hang out";
const clock = (d: Date) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** Say you are up for something, to the friends you pick, for a short while. Off until you turn it on. */
export default function FreeNow() {
  const { session } = useAuth();
  const { friends } = useFriends();
  const p = usePresence(session?.user.id ?? "");
  const [intent, setIntent] = useState<Intent>("coffee");
  const [minutes, setMinutes] = useState(30);
  const [audience, setAudience] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toggle = (id: string) => setAudience((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));

  async function on() {
    setBusy(true); setError(""); haptic("select");
    const problem = await p.turnOn(intent, minutes, audience);
    setBusy(false);
    if (problem) setError(problem);
  }
  async function off() {
    setBusy(true); setError("");
    const problem = await p.turnOff();
    setBusy(false);
    if (problem) setError(problem);
  }

  const others = p.friends.map((s) => ({ ...s, friend: friends.find((f) => f.id === s.id) })).filter((s) => s.friend);

  return (
    <div className="fnow">
      <header><h2>Free now</h2><p className="muted">Share a short status with friends you pick. No location, and it ends by itself.</p></header>

      {p.ready && !p.available ? <p className="ftw-notice">Free now isn’t switched on yet.</p> : (
        <>
          <div className="fnow-mine" role="status">
            <div>
              <b>{p.mine ? `You’re up for ${label(p.mine.intent).toLowerCase()}` : "Your status: off"}</b>
              <small>{p.mine ? `Ends at ${clock(p.mine.until)}` : "It ends automatically once you turn it on."}</small>
            </div>
            {p.mine
              ? <button type="button" className="btn sm" disabled={busy} onClick={() => void off()}>Turn off</button>
              : <button type="button" className="btn sm primary" disabled={busy || audience.length === 0 || !p.ready} onClick={() => void on()}>{busy ? "Setting…" : "Set status"}</button>}
          </div>

          {!p.mine && (
            <>
              <fieldset>
                <legend>What are you up for?</legend>
                {INTENTS.map((i) => <button key={i.id} type="button" className="fat-opt" aria-pressed={intent === i.id} onClick={() => setIntent(i.id)}>{i.label}</button>)}
              </fieldset>
              <fieldset>
                <legend>For how long</legend>
                {LENGTHS.map((m) => <button key={m} type="button" className="fat-opt" aria-pressed={minutes === m} onClick={() => setMinutes(m)}>{m} min</button>)}
              </fieldset>
              <fieldset>
                <legend>Who sees it · {audience.length} picked</legend>
                {friends.length === 0 && <p className="muted">Add a friend first.</p>}
                {friends.map((f) => (
                  <button key={f.id} type="button" className="fnow-who" aria-pressed={audience.includes(f.id)} onClick={() => toggle(f.id)}>
                    <Avatar name={f.name} id={f.id} size={28} />{f.name.split(" ")[0]}{audience.includes(f.id) && <Check size={14} aria-hidden="true" />}
                  </button>
                ))}
              </fieldset>
            </>
          )}
          {error && <p className="error" role="alert">{error}</p>}

          <section aria-labelledby="fnow-others">
            <h3 id="fnow-others">Friends who are up for something</h3>
            {others.length === 0 ? <p className="muted">Nobody has a status on right now.</p> : (
              <ul className="fnow-list">
                {others.map((s) => (
                  <li key={s.id}>
                    <Avatar name={s.friend!.name} id={s.id} size={40} />
                    <span><b>{s.friend!.name}</b><small>{label(s.intent)} · until {clock(s.until)}</small></span>
                    <Link className="btn sm" to="/app/plans?tab=free" state={{ syncWith: [s.id] }}>Make a plan</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
