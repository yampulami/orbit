import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarPlus, Link2, Star } from "lucide-react";
import { eventActions, hostedBy, type CampusEvent } from "../lib/campusEvents";
import { downloadIcs } from "../lib/eventTools";
import { countdown, eventFlavor, hueFor } from "../lib/look";
import { notice } from "../lib/notice";
import EventAction from "./EventAction";
import EventCheckin from "./EventCheckin";
import Popup from "./Popup";
import RichText from "./RichText";

/** An event's details, or the host's controls for it, in a popup that grows out of the button you pressed. */
export default function EventPopup({ e, conflict, manage = false, from, onClose }: { e: CampusEvent; conflict: string | null; manage?: boolean; from?: DOMRect | null; onClose: () => void }) {
  const [managing, setManaging] = useState(manage && !!e.manage);
  const [sure, setSure] = useState(false);
  const flavor = eventFlavor(e.title, e.description);
  const when = e.canceled ? null : countdown(e.startsAt, e.endsAt, new Date());
  const s = new Date(e.startsAt);
  const today = s.toDateString() === new Date().toDateString();
  const kick = e.canceled ? "CANCELLED" : when?.tone === "live" ? "HAPPENING NOW" : today ? (s.getHours() >= 17 ? "TONIGHT ON CAMPUS" : "TODAY ON CAMPUS") : s.toLocaleDateString(undefined, { weekday: "long" }).toUpperCase() + " ON CAMPUS";
  const t = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const live = e.status === "published";
  const link = `${window.location.origin}/app/campus?tab=events&event=${encodeURIComponent(e.id)}`;
  const share = async () => {
    try { await navigator.clipboard.writeText(link); notice.show({ icon: "pin", title: "Link copied", message: "Anyone on campus can open it.", ms: 3000 }); }
    catch { notice.show({ icon: "pin", title: "Could not copy", message: link, ms: 6000 }); }
  };

  if (managing) {
    return (
      <Popup title="Manage event" description={e.title} from={from} onClose={onClose}
        footer={<><button type="button" className="btn" onClick={() => setManaging(false)}>Back</button><button type="button" className="btn primary" onClick={onClose}>Done</button></>}>
        <EventCheckin e={e} />
        {!e.canceled && (sure
          ? <p className="pop-sure"><span>Cancel this event? People who said going or interested are told.</span><button type="button" className="btn danger" onClick={() => { void eventActions.cancel(e.id); setSure(false); notice.show({ icon: "calendar", title: "Event cancelled", message: "People who said going or interested have been told.", ms: 4000 }); }}>Yes, cancel it</button><button type="button" className="btn" onClick={() => setSure(false)}>Keep it</button></p>
          : <button type="button" className="link-btn pop-cancel" onClick={() => setSure(true)}>Cancel event</button>)}
      </Popup>
    );
  }

  return (
    <Popup title={<RichText text={e.title} />} label={`Details: ${e.title}`} description={<><span className={e.kind === "official" ? "evd-off" : ""}>{e.kind === "official" ? "Official" : "Student event"}</span> • {hostedBy(e)}</>} from={from} onClose={onClose}
      footer={live ? <EventAction e={e} conflict={null} onOpen={() => setManaging(true)} /> : undefined}>
      <div className="evd-poster" style={{ ["--h" as string]: hueFor(e.host) }} aria-hidden="true"><b>{(flavor?.label ?? e.title).toUpperCase().slice(0, 28)}</b><span>{kick}</span></div>
      {e.canceled && <p className="cevent-cancel" role="status">This event was cancelled. People who said going or interested were told.</p>}
      {conflict && !e.canceled && <p className="ev-conflict" role="status">{conflict}</p>}
      <div className="evd-facts">
        <p><b>{s.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</b><span>{t(s)}{e.endsAt ? `–${t(new Date(e.endsAt))}` : ""}</span></p>
        {e.place && <p><b>{e.place}</b><Link to={`/app/campus?tab=map&place=${encodeURIComponent(e.place)}`} className="evd-map" onClick={onClose}>View on campus map</Link></p>}
        <p><b>{e.going} going</b>{e.interested > 0 && <span>{e.interested} interested</span>}</p>
      </div>
      {e.description && <section><h3>About this event</h3><p><RichText text={e.description} /></p></section>}
      <div className="evd-more">
        <button type="button" className="link-btn" onClick={() => downloadIcs(e)}><CalendarPlus size={14} aria-hidden="true" /> Add to calendar</button>
        {live && !e.canceled && !e.mineHost && <button type="button" className="link-btn" aria-pressed={e.mine === "interested"} onClick={() => eventActions.respond(e.id, e.mine === "interested" ? null : "interested")}><Star size={14} aria-hidden="true" /> {e.mine === "interested" ? "Saved" : "Save"}</button>}
        <button type="button" className="link-btn" onClick={() => void share()}><Link2 size={14} aria-hidden="true" /> Share</button>
      </div>
    </Popup>
  );
}
