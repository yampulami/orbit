import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { CalendarPlus, Check, MapPin, Star, X } from "lucide-react";
import { eventActions, hostedBy, type CampusEvent } from "../lib/campusEvents";
import { downloadIcs } from "../lib/eventTools";
import { EventBadge, eventWhen } from "./EventCard";
import RichText from "./RichText";

/** One event's full details beside the list, so you never lose your place. Escape or the X closes it and you are back on the same row. */
export default function EventDrawer({ e, conflict, onClose }: { e: CampusEvent; conflict: string | null; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const on = (k: KeyboardEvent) => { if (k.key === "Escape") onClose(); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [e.id, onClose]);
  const going = e.mine === "going";
  const live = e.status === "published" && !e.canceled;
  return (
    <aside className="ev-drawer" role="dialog" aria-label={`Details: ${e.title}`}>
      <header>
        <EventBadge e={e} />
        <button ref={close} type="button" className="ac-icon" aria-label="Close details" onClick={onClose}><X size={18} aria-hidden="true" /></button>
      </header>
      <h2><RichText text={e.title} /></h2>
      <p className="muted">by {hostedBy(e)}</p>
      {e.canceled && <p className="cevent-cancel" role="status">This event was cancelled.</p>}
      <dl className="evd-facts">
        <div><dt>When</dt><dd>{eventWhen(e)}</dd></div>
        {e.place && <div><dt>Where</dt><dd>{e.place} <Link to="/app/campus?tab=map" className="evd-map"><MapPin size={13} aria-hidden="true" /> View on campus map</Link></dd></div>}
        <div><dt>Going</dt><dd>{e.going}{e.interested > 0 ? ` · ${e.interested} interested` : ""}</dd></div>
      </dl>
      {conflict && <p className="ev-conflict" role="status">{conflict}</p>}
      {e.description && <section><h3>About this event</h3><p><RichText text={e.description} /></p></section>}
      {live && !e.mineHost && (
        <div className="evd-actions">
          <button type="button" className={"btn" + (going ? "" : " primary")} aria-pressed={going} onClick={() => eventActions.respond(e.id, going ? null : "going")}>{going ? <><Check size={15} aria-hidden="true" /> You are going</> : "Join event"}</button>
          <button type="button" className="btn" aria-pressed={e.mine === "interested"} onClick={() => eventActions.respond(e.id, e.mine === "interested" ? null : "interested")}><Star size={15} aria-hidden="true" /> {e.mine === "interested" ? "Interested" : "Save"}</button>
        </div>
      )}
      {live && e.mineHost && <p className="ev-hosting"><Check size={13} aria-hidden="true" /> You are hosting this</p>}
      <button type="button" className="link-btn evd-cal" onClick={() => downloadIcs(e)}><CalendarPlus size={14} aria-hidden="true" /> Add to calendar</button>
    </aside>
  );
}
