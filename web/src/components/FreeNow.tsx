import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import Avatar from "./Avatar";
import { useAuth } from "../lib/auth";
import { useFriends } from "../lib/friends";
import { INTENTS, usePresence, type Intent } from "../lib/presence";
import { haptic } from "../lib/haptics";

const LENGTHS = [15, 30, 60];
const label = (i: Intent) => INTENTS.find((x) => x.id === i)?.label ?? "Hang out";
const clock = (d: Date) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** Say you are up for something, to the friends you pick, for a short while. Off until you turn it on. */
export default function FreeNow({ onPlan, start = false, onComposing }: { /** "Plan" on a friend who is up for something. */ onPlan: (id: string, doing: string) => void; /** Open the status form straight away. */ start?: boolean; onComposing?: (on: boolean) => void }) {
  const { session } = useAuth();
  const { friends } = useFriends();
  const p = usePresence(session?.user.id ?? "");
  const [intent, setIntent] = useState<Intent>("coffee");
  const [minutes, setMinutes] = useState(30);
  const [audience, setAudience] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [composing, setComposing] = useState(start);
  const compose = (on: boolean) => { setComposing(on); setError(""); onComposing?.(on); };
  const toggle = (id: string) => setAudience((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));

  async function on() {
    setBusy(true); setError(""); haptic("select");
    const problem = await p.turnOn(intent, minutes, audience);
    setBusy(false);
    if (problem) setError(problem);
    else compose(false);
  }
  async function off() {
    setBusy(true); setError("");
    const problem = await p.turnOff();
    setBusy(false);
    if (problem) setError(problem);
  }

  const others = p.friends.map((s) => ({ ...s, friend: friends.find((f) => f.id === s.id) })).filter((s) => s.friend);

  const mine = p.mine;
  const open = composing && !mine;

  return (
    <div className="fnow">
      <header>
        <h3>{open ? "Set your status" : "Free now"}</h3>
        {!open && others.length > 0 && <span className="fnow-count">{others.length} {others.length === 1 ? "friend" : "friends"}</span>}
        {open && <button type="button" className="ac-icon" aria-label="Close" onClick={() => compose(false)}><X size={18} aria-hidden="true" /></button>}
      </header>

      {p.ready && !p.available ? <p className="muted">Free now isn’t switched on yet.</p> : open ? (
        <>
          <p className="muted">Friends you pick see it until it ends. No location.</p>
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
                <Avatar name={f.name} id={f.id} size={24} />{f.name.split(" ")[0]}{audience.includes(f.id) && <Check size={14} aria-hidden="true" />}
              </button>
            ))}
          </fieldset>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="button" className="btn primary" disabled={busy || audience.length === 0 || !p.ready} onClick={() => void on()}>{busy ? "Setting…" : "Share status"}</button>
          {audience.length === 0 && <p className="muted">Pick at least one friend.</p>}
        </>
      ) : (
        <>
          <p className="muted">Friends who actively shared a status.</p>
          {others.length === 0 ? <p className="muted">No friend has a status on right now.</p> : (
            <ul className="fnow-list">
              {others.map((s) => (
                <li key={s.id}>
                  <Avatar name={s.friend!.name} id={s.id} size={34} />
                  <span><b>{s.friend!.name.split(" ")[0]}</b><small>{label(s.intent)} · {Math.max(1, Math.ceil((s.until.getTime() - p.now.getTime()) / 60000))} min left</small></span>
                  <button type="button" className="link-btn" onClick={() => onPlan(s.id, label(s.intent))}>Invite</button>
                </li>
              ))}
            </ul>
          )}
          <div className="fnow-mine" role="status">
            <div>
              <b>{mine ? `You’re up for ${label(mine.intent).toLowerCase()}` : "Your status"}</b>
              <small>{mine ? `Ends at ${clock(mine.until)}` : "Off. Share what you’re up for with friends."}</small>
            </div>
            {mine
              ? <button type="button" className="btn sm" disabled={busy} onClick={() => void off()}>Turn off</button>
              : <button type="button" className="btn sm" onClick={() => compose(true)}><Plus size={14} aria-hidden="true" /> Set status</button>}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
        </>
      )}
    </div>
  );
}
