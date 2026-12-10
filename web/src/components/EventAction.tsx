import { useState } from "react";
import { Check } from "lucide-react";
import { eventActions, type CampusEvent } from "../lib/campusEvents";
import { cheer, goingLine } from "../lib/cheer";
import { meetingLink, primaryFor } from "../lib/eventTools";
import { ArrowButton, FlowButton } from "./FancyButton";

/** The one button that fits where you are with this event: Join, then Going with a quick Undo, Get directions when it is about to start, Manage for the host, and so on. */
export default function EventAction({ e, conflict, onOpen, wide = false }: { e: CampusEvent; conflict: string | null; onOpen: (e: CampusEvent, manage?: boolean) => void; wide?: boolean }) {
  const [burst, setBurst] = useState(0);
  const kind = primaryFor(e, conflict);
  const join = () => { setBurst((n) => n + 1); cheer.show(goingLine(burst)); eventActions.respond(e.id, "going"); };
  const undo = <button type="button" className="link-btn ev-undo" onClick={() => eventActions.respond(e.id, null)}>Undo</button>;
  return (
    <span className={"ev-act" + (wide ? " wide" : "")}>
      {kind === "join" && (
        <span className="ev-join">
          <ArrowButton wide={wide} onClick={join}>Join event</ArrowButton>
          {burst > 0 && <span key={burst} className="ev-burst" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} style={{ ["--a" as string]: `${i * 45}deg` }} />)}</span>}
        </span>
      )}
      {kind === "going" && <><span className="ev-going" role="status"><Check size={14} aria-hidden="true" /> Going</span>{undo}</>}
      {kind === "directions" && <><ArrowButton wide={wide} to={`/app/campus?tab=map&place=${encodeURIComponent(e.place)}`}>Get directions</ArrowButton><span className="ev-going" role="status"><Check size={14} aria-hidden="true" /> Going</span>{undo}</>}
      {kind === "meeting" && <ArrowButton wide={wide} href={meetingLink(e)!}>Join meeting</ArrowButton>}
      {kind === "manage" && <ArrowButton wide={wide} onClick={() => onOpen(e, true)}>Manage event</ArrowButton>}
      {kind === "conflict" && <FlowButton wide={wide} onClick={() => onOpen(e)}>View conflict</FlowButton>}
      {kind === "details" && <FlowButton wide={wide} onClick={() => onOpen(e)}>Cancellation details</FlowButton>}
    </span>
  );
}
