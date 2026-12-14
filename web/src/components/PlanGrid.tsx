import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import { Bell, CalendarDays, GraduationCap, Home, Users } from "lucide-react";
import { columns, MIN_BLOCK, type Item, type Source } from "../lib/planItems";
import { timeLabel } from "../lib/freeTime";

export type View = "day" | "week" | "month" | "agenda";

export const SOURCE_ICON: Record<Source, typeof Bell> = { plan: Users, class: GraduationCap, event: CalendarDays, reminder: Bell, chore: Home };
const WORD: Record<Source, string> = { plan: "Plan", class: "Class", event: "Campus event", reminder: "Reminder", chore: "Chore" };
const MIN_ROW = 26; // the shortest an hour is drawn before the grid scrolls instead

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** The days a view covers, from the day that is picked. Weeks start on Monday. */
export function daysOf(view: View, at: Date): Date[] {
  if (view === "day") return [addDays(at, 0)];
  if (view === "week") { const mon = addDays(at, -((at.getDay() + 6) % 7)); return Array.from({ length: 7 }, (_, i) => addDays(mon, i)); }
  if (view === "agenda") return Array.from({ length: 14 }, (_, i) => addDays(at, i));
  const first = new Date(at.getFullYear(), at.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const total = new Date(at.getFullYear(), at.getMonth() + 1, 0).getDate();
  return Array.from({ length: Math.ceil((lead + total) / 7) * 7 }, (_, i) => addDays(first, i - lead));
}

const span = (i: Item) => (i.start === undefined ? "All day" : i.source === "reminder" ? timeLabel(i.start) : `${timeLabel(i.start)} to ${timeLabel((i.start + i.len) % 1440)}`);
const state = (i: Item) => (i.answer === "pending" ? "waiting for your answer" : i.answer === "no" ? "you are not going" : i.done ? "done" : "");
export const describe = (i: Item) => [i.title, WORD[i.source], span(i), i.place, state(i)].filter(Boolean).join(", ");
const classes = (i: Item) => `s-${i.source}` + (i.answer === "pending" ? " pending" : "") + (i.answer === "no" || i.done ? " off" : "") + (i.unjoined ? " unjoined" : "");

type Props = {
  view: View;
  at: Date;
  items: Map<string, Item[]>;
  onDay: (d: Date) => void;
  onOpen: (i: Item) => void;
  onSlot: (d: Date, minutes: number) => void;
};

export default function PlanGrid({ view, at, items, onDay, onOpen, onSlot }: Props) {
  const [now, setNow] = useState(() => new Date());
  const scroller = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);

  const days = daysOf(view, at);
  const picked = at.toDateString(), today = now.toDateString();
  const timed = days.flatMap((d) => (items.get(d.toDateString()) ?? []).filter((i) => i.start !== undefined));
  // 8 AM to 10 PM, stretched so nothing is ever left out.
  const first = Math.max(0, Math.min(8, ...timed.map((i) => Math.floor(i.start! / 60))));
  const last = Math.min(24, Math.max(22, ...timed.map((i) => Math.ceil((i.start! + Math.max(i.len, MIN_BLOCK)) / 60))));
  const hours = Array.from({ length: last - first }, (_, i) => first + i);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  // An hour is as tall as it needs to be for the whole day to fit the space, so there is nothing to scroll.
  const [ROW, setRow] = useState(48);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const fit = () => setRow(Math.max(MIN_ROW, Math.floor(el.clientHeight / hours.length)));
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [view, hours.length]);

  // Where it still cannot all fit, open a little above the first thing today (or now).
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const earliest = timed.length ? Math.min(...timed.map((i) => i.start!)) : nowMin;
    el.scrollTop = Math.max(0, (earliest / 60 - first - 0.5) * ROW);
  }, [view, days[0].toDateString(), first, ROW]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arrow keys move the picked day, from a day heading or a month square.
  const keys = (e: KeyboardEvent) => {
    if (!(e.target as HTMLElement).closest("[data-day]")) return;
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : view === "month" && e.key === "ArrowUp" ? -7 : view === "month" && e.key === "ArrowDown" ? 7 : 0;
    if (!step) return;
    e.preventDefault();
    const next = addDays(at, step);
    onDay(next);
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-day="${next.toDateString()}"]`)?.focus());
  };

  const block = (i: Item, style?: CSSProperties) => {
    // Short blocks have room for one line only; taller ones let the name run onto a second.
    const h = typeof style?.height === "number" ? style.height : 99;
    return (
      <button key={i.key} type="button" className={`pg-ev ${classes(i)}${h < 34 ? " tiny" : h >= 50 ? " tall" : ""}`} style={style} aria-label={describe(i)} title={describe(i)} onClick={(e) => { e.stopPropagation(); onOpen(i); }}>
        <strong>{i.title}</strong>
        <span>{i.answer === "pending" ? "Invite · " : ""}{i.start === undefined ? "All day" : timeLabel(i.start)}{i.place ? ` · ${i.place}` : ""}</span>
      </button>
    );
  };

  if (view === "agenda") {
    const busy = days.filter((d) => (items.get(d.toDateString()) ?? []).length);
    return (
      <div className="pg pg-agenda">
        {busy.length === 0 && <p className="muted pg-none">Nothing on the next two weeks.</p>}
        {busy.map((d) => (
          <section key={d.toDateString()}>
            <h3>{d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</h3>
            {items.get(d.toDateString())!.map((i) => block(i))}
          </section>
        ))}
      </div>
    );
  }

  if (view === "month") {
    return (
      <div className="pg pg-month" ref={root} onKeyDown={keys}>
        {days.slice(0, 7).map((d) => <span key={d.getDay()} className="pg-wd" aria-hidden="true">{d.toLocaleDateString(undefined, { weekday: "short" })}</span>)}
        {days.map((d) => {
          const k = d.toDateString();
          const list = items.get(k) ?? [];
          return (
            <div key={k} className={"pg-cell" + (d.getMonth() !== at.getMonth() ? " out" : "") + (k === picked ? " sel" : "")}>
              <button type="button" data-day={k} tabIndex={k === picked ? 0 : -1} className={"pg-num" + (k === today ? " today" : "")} aria-pressed={k === picked} aria-label={`${d.toLocaleDateString(undefined, { dateStyle: "full" })}, ${list.length} ${list.length === 1 ? "item" : "items"}`} onClick={() => onDay(d)}>{d.getDate()}</button>
              {list.slice(0, 2).map((i) => <button key={i.key} type="button" className={`pg-line ${classes(i)}`} aria-label={describe(i)} onClick={() => onOpen(i)}>{i.title}</button>)}
              {list.length > 2 && <button type="button" className="pg-rest" onClick={() => onDay(d)}>+{list.length - 2} more</button>}
            </div>
          );
        })}
      </div>
    );
  }

  const cols = { gridTemplateColumns: `52px repeat(${days.length}, minmax(0,1fr))` };
  const allDay = days.some((d) => (items.get(d.toDateString()) ?? []).some((i) => i.start === undefined));
  const slot = (d: Date) => (e: MouseEvent<HTMLDivElement>) => {
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    onSlot(d, Math.min(23 * 60, Math.floor(((y / ROW) + first) * 2) * 30));
  };

  return (
    <div className="pg" ref={root} onKeyDown={keys}>
      <div className="pg-cols pg-head" style={cols}>
        <span />
        {days.map((d) => {
          const k = d.toDateString();
          return (
            <button key={k} type="button" data-day={k} className={"pg-dh" + (k === today ? " today" : "")} aria-pressed={k === picked} onClick={() => onDay(d)}>
              <span>{d.toLocaleDateString(undefined, { weekday: "short" })}</span><b>{d.getDate()}</b>
              <i aria-hidden="true">{(items.get(k) ?? []).slice(0, 3).map((x) => <u key={x.key} />)}</i>
            </button>
          );
        })}
      </div>
      {allDay && (
        <div className="pg-cols pg-allday" style={cols}>
          <span className="pg-lab">All day</span>
          {days.map((d) => {
            const list = (items.get(d.toDateString()) ?? []).filter((i) => i.start === undefined);
            return (
              <div key={d.toDateString()}>
                {list.slice(0, 2).map((i) => <button key={i.key} type="button" className={`pg-line ${classes(i)}`} aria-label={describe(i)} onClick={() => onOpen(i)}>{i.title}</button>)}
                {list.length > 2 && <button type="button" className="pg-rest" onClick={() => onDay(d)}>+{list.length - 2} more</button>}
              </div>
            );
          })}
        </div>
      )}
      <div className="pg-scroll" ref={scroller} tabIndex={0} aria-label="Hours">
        <div className="pg-cols pg-body" style={{ ...cols, height: hours.length * ROW }}>
          <div className="pg-hours">{hours.map((h, n) => <span key={h} style={{ top: n * ROW }}>{h % 12 || 12} {h < 12 ? "AM" : "PM"}</span>)}</div>
          {days.map((d) => {
            const k = d.toDateString();
            const { placed, overflow } = columns(items.get(k) ?? [], days.length > 1 ? 2 : 4);
            const box = (start: number, len: number, col: number, n: number): CSSProperties => ({ top: ((start - first * 60) / 60) * ROW + 1, height: (Math.max(len, MIN_BLOCK) / 60) * ROW - 3, left: `calc(${(col / n) * 100}% + 2px)`, width: `calc(${100 / n}% - 4px)` });
            return (
              // A click on empty space starts a plan there. The New plan button does the same from the keyboard.
              <div key={k} className={"pg-day" + (k === picked ? " sel" : "") + (k === today ? " today" : "")} style={{ backgroundSize: `100% ${ROW}px` }} onClick={slot(d)}>
                {placed.map((p) => block(p.item, box(p.item.start!, p.item.len, p.col, p.cols)))}
                {overflow.map((o) => <button key={`more-${o.start}`} type="button" className="pg-ev pg-plus" style={box(o.start, o.len, o.col, o.cols)} aria-label={`${o.hidden.length} more at this time: ${o.hidden.map((i) => i.title).join(", ")}`} onClick={(e) => { e.stopPropagation(); onDay(d); }}>+{o.hidden.length}</button>)}
                {k === today && nowMin >= first * 60 && nowMin <= last * 60 && <i className="pg-now" style={{ top: ((nowMin - first * 60) / 60) * ROW }} aria-hidden="true" />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
