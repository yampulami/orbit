import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import HangoutCard from "./HangoutCard";
import DateTimeField from "./DateTimeField";
import Dropdown from "./Dropdown";
import SuggestInput from "./SuggestInput";
import { useHang } from "../lib/hangouts";
import { reminderActions, useReminders, ymd } from "../lib/reminders";
import { DAY_NAMES, useClasses } from "../lib/classes";
import { useCampusEvents } from "../lib/campusEvents";
import { useMapPlaces } from "../lib/mapPlaces";
import { timeLabel } from "../lib/freeTime";
import { notice } from "../lib/notice";
import { clashes, type Item } from "../lib/planItems";

/** Takes the place of the day panel on the right until it is closed. Escape closes it, and focus goes back to where it came from. */
export function Pane({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const shut = useRef(onClose);
  shut.current = onClose;
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    close.current?.focus({ preventScroll: true });
    // On a narrow window the column sits under the calendar, so bring it into view.
    box.current?.scrollIntoView({ block: "nearest" });
    const on = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) shut.current(); };
    window.addEventListener("keydown", on);
    return () => { window.removeEventListener("keydown", on); from?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <aside ref={box} className="pd" aria-label={title}>
      <header><h2>{title}</h2><button ref={close} type="button" className="pi-icon" aria-label="Close" onClick={onClose}><X size={17} aria-hidden="true" /></button></header>
      {children}
    </aside>
  );
}

const when = (i: Item) => {
  const day = new Date(i.day).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  return i.start === undefined ? `${day} · All day` : `${day} · ${timeLabel(i.start)}${i.source === "reminder" ? "" : ` to ${timeLabel((i.start + i.len) % 1440)}`}`;
};

/** One thing from the calendar, opened without leaving it. */
export function ItemDetails({ item, onClose, onSchedule }: { item: Item; onClose: () => void; onSchedule: () => void }) {
  const { groups, hangouts } = useHang();
  const reminders = useReminders();
  const classes = useClasses();
  const events = useCampusEvents().events;
  const plan = item.source === "plan" ? hangouts.find((h) => h.id === item.id) : undefined;
  const reminder = item.source === "reminder" ? reminders.find((r) => r.id === item.id) : undefined;
  const cls = item.source === "class" ? classes.find((c) => c.id === item.id) : undefined;
  const event = item.source === "event" ? events.find((e) => e.id === item.id) : undefined;
  const group = plan ? groups.find((g) => g.id === plan.groupId) : undefined;
  const kind = { plan: "Plan", class: "Class", event: "Campus event", reminder: "Reminder", chore: "Chore" }[item.source];

  return (
    <Pane title={kind} onClose={onClose}>
      {plan ? (
        <>
          <HangoutCard h={plan} group={group?.name ?? ""} tone={0} />
          {group && <Link className="btn" to="/app/chats?tab=groups" state={{ group: group.id }}>Open the chat</Link>}
        </>
      ) : (
        <div className="pd-body">
          <h3>{item.title}</h3>
          <p>{when(item)}</p>
          {item.place && <p className="muted">{item.place}</p>}
          {cls && <p className="muted">Every {cls.days.map((d) => DAY_NAMES[d]).join(", ")}</p>}
          {event && <p className="muted">{event.going} going</p>}
          {event && <Link className="btn primary" to={`/app/campus?tab=events&event=${encodeURIComponent(event.id)}`}>Open the event</Link>}
          {event?.place && <Link className="btn" to={`/app/campus?tab=map&place=${encodeURIComponent(event.place)}`}>View on campus map</Link>}
          {cls && <button type="button" className="btn" onClick={onSchedule}>Edit my schedule</button>}
          {reminder && (
            <>
              <button type="button" className="btn primary" onClick={() => { reminderActions.setDone(reminder.id, !reminder.done); onClose(); }}>{reminder.done ? "Mark not done" : "Mark done"}</button>
              {!reminder.done && <button type="button" className="btn" onClick={() => { reminderActions.snooze(reminder.id, 60); onClose(); }}>Snooze 1 hour</button>}
              <button type="button" className="link-btn" onClick={() => { reminderActions.remove(reminder.id); onClose(); }}>Delete</button>
            </>
          )}
          {item.source === "chore" && <Link className="btn" to="/app/roommates" state={{ section: "tasks" }}>Open house tasks</Link>}
        </div>
      )}
    </Pane>
  );
}

export type NewPlan = { title: string; place: string; at: string; minutes: number };
const two = (n: number) => String(n).padStart(2, "0");
export const localInput = (d: Date) => `${ymd(d)}T${two(d.getHours())}:${two(d.getMinutes())}`;

/** A new plan, started right on the calendar. Nothing is saved or sent until one of the two buttons is pressed. */
export function Composer({ draft, onChange, list, onClose, onInvite }: { draft: NewPlan; onChange: (d: NewPlan) => void; /** What is already on the chosen day. */ list: Item[]; onClose: () => void; onInvite: () => void }) {
  const { live: places } = useMapPlaces();
  const start = draft.at ? new Date(draft.at) : null;
  const hit = start ? clashes(list, start.getHours() * 60 + start.getMinutes(), draft.minutes) : [];
  const set = (p: Partial<NewPlan>) => onChange({ ...draft, ...p });
  const save = () => {
    if (!start || !draft.title.trim()) return;
    const title = (draft.place.trim() ? `${draft.title.trim()} · ${draft.place.trim()}` : draft.title.trim()).slice(0, 80);
    reminderActions.add(title, ymd(start), `${two(start.getHours())}:${two(start.getMinutes())}`);
    notice.show({ icon: "calendar", title: "Saved", message: "Only you can see it.", ms: 3000 });
    onChange({ ...draft, title: "", place: "" });
    onClose();
  };
  return (
    <Pane title="New plan" onClose={onClose}>
      <div className="pd-body">
        <label className="ftw-field">What<input value={draft.title} maxLength={60} placeholder="Study together" onChange={(e) => set({ title: e.target.value })} /></label>
        <DateTimeField label="When" value={draft.at} onChange={(v) => set({ at: v })} optional placeholder="Pick a day and time" />
        <Dropdown label="How long" value={draft.minutes} onChange={(v) => set({ minutes: v })} options={[30, 60, 90, 120].map((m) => ({ value: m, label: m < 60 ? `${m} min` : m === 60 ? "1 hour" : `${m / 60} hours` }))} />
        <div className="ftw-field"><label htmlFor="pd-where">Where</label><SuggestInput id="pd-where" value={draft.place} onChange={(v) => set({ place: v.slice(0, 120) })} options={places.filter((p) => p.category !== "transit").map((p) => p.name)} placeholder="Add a place" /></div>
        {hit.length > 0 && <p className="ftw-warn" role="status">Overlaps {hit.map((i) => i.title).join(", ")}.</p>}
        <button type="button" className="btn primary" onClick={onInvite}>Invite friends</button>
        <button type="button" className="btn" disabled={!start || !draft.title.trim()} onClick={save}>Save just for me</button>
        <p className="muted">Nothing is sent yet. Saving for yourself adds it as a reminder only you see.</p>
      </div>
    </Pane>
  );
}
