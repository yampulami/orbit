import { useState } from "react";
import { Check } from "lucide-react";
import { pollActions, tally, type Poll } from "../lib/timePolls";
import { clashesWith } from "../lib/myBusy";
import { useBusyInput } from "../lib/useMyBusy";
import { haptic } from "../lib/haptics";

const when = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
};

/** A vote on times, in the group chat: tick every time you can make. The person who asked locks one in. */
export default function PollCard({ poll }: { poll: Poll }) {
  const input = useBusyInput();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { counts, leader } = tally(poll);
  const picks = poll.votes.You ?? [];
  const say = (p: Promise<string | null>) => { setError(""); void p.then((e) => { setError(e ?? ""); setBusy(false); }); };
  const toggle = (i: number) => { haptic("select"); say(pollActions.vote(poll.id, picks.includes(i) ? picks.filter((x) => x !== i) : [...picks, i])); };
  return (
    <article className="poll" aria-label={`Vote on a time for ${poll.title}`}>
      <h3>{poll.title}: which time works?</h3>
      <ul>
        {poll.options.map((o, i) => {
          const names = Object.entries(poll.votes).filter(([, p]) => p.includes(i)).map(([n]) => n);
          const clash = clashesWith(input, new Date(o), poll.minutes)[0];
          const past = new Date(o).getTime() <= Date.now();
          return (
            <li key={o} data-lead={i === leader ? "" : undefined}>
              <button type="button" className="poll-opt" aria-pressed={picks.includes(i)} disabled={past} onClick={() => toggle(i)}>
                <span className="poll-box" aria-hidden="true">{picks.includes(i) && <Check size={13} />}</span>
                <span className="poll-when">{when(o)}
                  <small>{past ? "Passed" : [counts[i] === 0 ? "Nobody yet" : `${counts[i]} can: ${names.join(", ")}`, ...(clash ? [`you have ${clash.label}`] : [])].join(" · ")}</small>
                </span>
              </button>
              {poll.mine && !past && <button type="button" className={i === leader ? "btn sm primary" : "link-btn"} disabled={busy} onClick={() => { setBusy(true); say(pollActions.lock(poll.id, i)); }}>Lock in</button>}
            </li>
          );
        })}
      </ul>
      {error && <p className="error" role="alert">{error}</p>}
      {poll.mine && <button type="button" className="link-btn poll-x" onClick={() => say(pollActions.withdraw(poll.id))}>Withdraw the vote</button>}
    </article>
  );
}
