import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarPlus, Link2, Star, X } from "lucide-react";
import { eventActions, hostedBy, type CampusEvent } from "../lib/campusEvents";
import { downloadIcs } from "../lib/eventTools";
import { eventFlavor, hueFor, countdown } from "../lib/look";
import { notice } from "../lib/notice";
import EventAction from "./EventAction";
import EventCheckin from "./EventCheckin";
import RichText from "./RichText";

/** One event's details beside the list, so you never lose your place. Escape or the X closes it and you are back on the same row. */
export default function EventDrawer({ e, conflict, manage = false, onClose }: { e: CampusEvent; conflict: string | null; manage?: boolean; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  const [managing, setManaging] = useState(manage);
  const [sure, setSure] = useState(false);
  useEffect(() => { setManaging(manage); setSure(false); }, [e.id, manage]);
  // onClose is a new function on every render; keep the latest in a ref so typing elsewhere does not pull focus back to the close button.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => { close.current?.focus({ preventScroll: true }); }, [e.id]);
  useEffect(() => {
    const on = (k: KeyboardEvent) => { if (k.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  const flavor = eventFlavor(e.title, e.description);
  const when = e.canceled ? null : countdown(e.startsAt, e.endsAt, new Date());
  const kick = e.canceled ? "CANCELLED" : when?.tone === "live" ? "HAPPENING NOW" : (new Date(e.startsAt).toDateString() === new Date().toDateString() ? (new Date(e.startsAt).getHours() >= 17 ? "TONIGHT ON CAMPUS" : "TODAY ON CAMPUS") : new Date(e.startsAt).toLocaleDateString(undefined, { weekday: "long" }).toUpperCase() + " ON CAMPUS");
  const s = new Date(e.startsAt);
  const t = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const live = e.status === "published";
  const link = `${window.location.origin}/app/campus?tab=events&event=${encodeURIComponent(e.id)}`;
  const share = async () => {
    try { await navigator.clipboard.writeText(link); notice.show({ icon: "pin", title: "Link copied", message: "Anyone on campus can open it.", ms: 3000 }); }
    catch { notice.show({ icon: "pin", title: "Could not copy", message: link, ms: 6000 }); }
  };
  return (
    <aside className="ev-drawer" role="dialog" aria-label={`Details: ${e.title}`} style={{ ["--h" as string]: hueFor(e.host) }}>
      <header><span className="evd-label">Event details</span><button ref={close} type="button" className="ac-icon" aria-label="Close details" onClick={onClose}><X size={18} aria-hidden="true" /></button></header>
      <div className="evd-poster" aria-hidden="true"><b>{(flavor?.label ?? e.title).toUpperCase().slice(0, 28)}</b><span>{kick}</span></div>
      <h2><RichText text={e.title} /></h2>
      <p className="evd-sub"><span className={e.kind === "official" ? "evd-off" : ""}>{e.kind === "official" ? "Official" : "Student event"}</span> • {hostedBy(e)}</p>
      {e.canceled && <p className="cevent-cancel" role="status">This event was cancelled. People who said going or interested were told.</p>}
      {conflict && !e.canceled && <p className="ev-conflict" role="status">{conflict}</p>}
      <div className="evd-facts">
        <p><b>{s.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</b><span>{t(s)}{e.endsAt ? `–${t(new Date(e.endsAt))}` : ""}</span></p>
        {e.place && <p><b>{e.place}</b><Link to={`/app/campus?tab=map&place=${encodeURIComponent(e.place)}`} className="evd-map">View on campus map</Link></p>}
        <p><b>{e.going} going</b>{e.interested > 0 && <span>{e.interested} interested</span>}</p>
      </div>
      {e.description && <section><h3>About this event</h3><p><RichText text={e.description} /></p></section>}
      {live && <EventAction e={e} conflict={null} wide onOpen={(x, m) => setManaging(m ?? !managing)} />}
      {managing && e.manage && (
        <section className="evd-manage" aria-label="Manage this event">
          <EventCheckin e={e} />
          {!e.canceled && (sure
            ? <span className="cevent-sure"><button type="button" className="btn danger" onClick={() => { void eventActions.cancel(e.id); setSure(false); notice.show({ icon: "calendar", title: "Event cancelled", message: "People who said going or interested have been told.", ms: 4000 }); }}>Yes, cancel it</button><button type="button" className="btn" onClick={() => setSure(false)}>Keep it</button></span>
            : <button type="button" className="link-btn" onClick={() => setSure(true)}>Cancel event</button>)}
        </section>
      )}
      <div className="evd-more">
        <button type="button" className="link-btn" onClick={() => downloadIcs(e)}><CalendarPlus size={14} aria-hidden="true" /> Add to calendar</button>
        {live && !e.canceled && !e.mineHost && <button type="button" className="link-btn" aria-pressed={e.mine === "interested"} onClick={() => eventActions.respond(e.id, e.mine === "interested" ? null : "interested")}><Star size={14} aria-hidden="true" /> {e.mine === "interested" ? "Saved" : "Save"}</button>}
        <button type="button" className="link-btn" onClick={() => void share()}><Link2 size={14} aria-hidden="true" /> Share</button>
      </div>
    </aside>
  );
}
