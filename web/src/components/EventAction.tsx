import { useState } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { eventActions, type CampusEvent } from "../lib/campusEvents";
import { cheer, goingLine } from "../lib/cheer";
import { meetingLink, primaryFor } from "../lib/eventTools";

/** The one button that fits where you are with this event: Join, then Going with a quick Undo, Get directions when it is about to start, Manage for the host, and so on. */
export default function EventAction({ e, conflict, onOpen, wide = false }: { e: CampusEvent; conflict: string | null; onOpen: (e: CampusEvent, manage?: boolean) => void; wide?: boolean }) {
  const [burst, setBurst] = useState(0);
  const kind = primaryFor(e, conflict);
  const cls = "btn" + (wide ? " wide" : "");
  const join = () => { setBurst((n) => n + 1); cheer.show(goingLine(burst)); eventActions.respond(e.id, "going"); };
  const undo = <button type="button" className="link-btn ev-undo" onClick={() => eventActions.respond(e.id, null)}>Undo</button>;
  return (
    <span className={"ev-act" + (wide ? " wide" : "")}>
      {kind === "join" && (
        <span className="ev-join">
          <button type="button" className={cls + " primary"} onClick={join}>Join event</button>
          {burst > 0 && <span key={burst} className="ev-burst" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} style={{ ["--a" as string]: `${i * 45}deg` }} />)}</span>}
        </span>
      )}
      {kind === "going" && <><span className="ev-going" role="status"><Check size={14} aria-hidden="true" /> Going</span>{undo}</>}
      {kind === "directions" && <><Link className={cls + " primary"} to={`/app/campus?tab=map&place=${encodeURIComponent(e.place)}`}>Get directions</Link><span className="ev-going" role="status"><Check size={14} aria-hidden="true" /> Going</span>{undo}</>}
      {kind === "meeting" && <a className={cls + " primary"} href={meetingLink(e)!} target="_blank" rel="noopener noreferrer">Join meeting</a>}
      {kind === "manage" && <button type="button" className={cls + " primary"} onClick={() => onOpen(e, true)}>Manage event</button>}
      {kind === "conflict" && <button type="button" className={cls} onClick={() => onOpen(e)}>View conflict</button>}
      {kind === "details" && <button type="button" className={cls} onClick={() => onOpen(e)}>Cancellation details</button>}
    </span>
  );
}
