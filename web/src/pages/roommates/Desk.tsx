import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ArrowLeft, CalendarClock, Check, MessagesSquare, Plus, Sofa } from "lucide-react";
import { YOU, type Group } from "../../lib/hangouts";
import { money, netBalances, roomActions, type Space, type Task } from "../../lib/roommates";
import { fromYmd, ymd } from "../../lib/reminders";
import { previewOf } from "../../lib/media";
import { Avatar } from "./Avatar";

export type Section = "overview" | "tasks" | "groceries" | "expenses" | "fairness" | "notes";
/** What the right column shows instead of the household summary. */
export type Panel = "" | "people" | "add" | "find";

const TABS: { id: Section; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "tasks", label: "Tasks" },
  { id: "groceries", label: "Groceries" },
  { id: "expenses", label: "Expenses" },
  { id: "fairness", label: "Fairness" },
  { id: "notes", label: "House notes" },
];

const short = (n: string) => (n === YOU ? "You" : n.split(" ")[0]);
const day = (d: string) => fromYmd(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** One chore that is mine: tick it off from the overview or the side column. */
function Chore({ t }: { t: Task }) {
  const late = !!t.due && t.due < ymd(new Date());
  return (
    <li className="rmd-row">
      <button type="button" className="check" role="checkbox" aria-checked={t.done} aria-label={`Complete ${t.title}`} onClick={() => roomActions.setTaskDone(t.id, true)}><Check size={14} strokeWidth={2.4} aria-hidden="true" /></button>
      <span className="rmd-main"><strong>{t.title}</strong><span className={late ? "late" : ""}>{t.due ? `${late ? "Overdue · " : "Due "}${day(t.due)} · ` : ""}{t.points} point{t.points === 1 ? "" : "s"}</span></span>
    </li>
  );
}

type Props = {
  space: Space;
  house?: Group;
  section: Section;
  setSection: (s: Section) => void;
  panel: Panel;
  setPanel: (p: Panel) => void;
  canFind: boolean;
  onChat: () => void;
  tool: ReactNode;
  children: ReactNode;
};

/** The wide-screen household: who lives here on top, one section at a time, and the house's news beside it. Fits the window. */
export default function Desk({ space, house, section, setSection, panel, setPanel, canFind, onChat, tool, children }: Props) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    // offsetTop, not the drawn position: the page is still sliding in when this first runs.
    const fit = () => { let top = 0; for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) top += n.offsetTop; el.style.setProperty("--rmd-top", `${top}px`); };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const open = space.tasks.filter((t) => !t.done);
  const mine = open.filter((t) => t.assignee === YOU).sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  const overdue = mine.filter((t) => t.due && t.due < ymd(new Date())).length;
  const toBuy = space.groceries.filter((g) => !g.bought);
  const owed = netBalances(space.members, space.expenses, space.payments)[YOU] ?? 0;
  const owedWords = owed < 0 ? "You owe" : owed > 0 ? "You are owed" : "Your balance";
  const news = (house?.messages ?? []).filter((m) => m.text).slice(-4).reverse();
  const count: Partial<Record<Section, number>> = { tasks: open.length, groceries: toBuy.length };
  const toggle = (p: Panel) => setPanel(panel === p ? "" : p);

  return (
    <div className="rmd" ref={root}>
      <h1 className="sr">Roommates</h1>
      <header className="rmd-head">
        <span className="rmd-mark" aria-hidden="true"><Sofa size={20} /></span>
        <div className="rmd-house">
          <h2>{space.name}</h2>
          <button type="button" className="rmd-who" aria-expanded={panel === "people"} onClick={() => toggle("people")}>
            <span className="rmd-faces" aria-hidden="true">{space.members.slice(0, 5).map((m) => <Avatar key={m} name={m} members={space.members} size={22} />)}</span>
            {space.members.length} roommate{space.members.length === 1 ? "" : "s"} · Private
          </button>
        </div>
        <div className="rmd-actions">
          {house && <button type="button" className="btn" onClick={onChat}><MessagesSquare size={16} aria-hidden="true" />House chat</button>}
          {canFind && <button type="button" className="btn" aria-expanded={panel === "find"} onClick={() => toggle("find")}><CalendarClock size={16} aria-hidden="true" />Find a time</button>}
          <button type="button" className="btn primary" aria-expanded={panel === "add"} onClick={() => toggle("add")}><Plus size={16} aria-hidden="true" />Add roommate</button>
        </div>
      </header>

      <div className="rmd-tabs" role="tablist" aria-label="Household sections">
        {TABS.map(({ id, label }) => <button key={id} type="button" role="tab" aria-selected={section === id} onClick={() => setSection(id)}>{label}{!!count[id] && <small>{count[id]}</small>}</button>)}
      </div>

      <div className="rmd-body">
        <section className="rmd-content" aria-label={TABS.find((t) => t.id === section)?.label}>
          {section !== "overview" ? children : (
            <>
              <div className="rmd-stats">
                <button type="button" onClick={() => setSection("tasks")}><span>My open chores</span><b>{mine.length}</b><span>{overdue ? `${overdue} overdue` : "Nothing overdue"}</span></button>
                <button type="button" onClick={() => setSection("groceries")}><span>Shopping list</span><b>{toBuy.length}</b><span>to buy</span></button>
                <button type="button" onClick={() => setSection("expenses")}><span>{owedWords}</span><b>{money(Math.abs(owed))}</b><span>See balances</span></button>
              </div>
              <div className="rmd-sect"><h3>My chores</h3><button type="button" onClick={() => setSection("tasks")}>All tasks</button></div>
              {mine.length === 0 ? <p className="rmd-none">No open chores for you.</p> : <ul>{mine.slice(0, 4).map((t) => <Chore key={t.id} t={t} />)}</ul>}
              <div className="rmd-sect"><h3>Shopping list</h3><button type="button" onClick={() => setSection("groceries")}>View list</button></div>
              {toBuy.length === 0 ? <p className="rmd-none">Everything is bought.</p> : (
                <ul>{toBuy.slice(0, 4).map((g) => (
                  <li key={g.id} className="rmd-row">
                    <button type="button" className="check" role="checkbox" aria-checked={false} aria-label={`Mark as purchased: ${g.name}`} onClick={() => roomActions.setBought(g.id, true)}><Check size={14} strokeWidth={2.4} aria-hidden="true" /></button>
                    <span className="rmd-main"><strong>{g.name}</strong><span>{g.category}</span></span>
                  </li>
                ))}</ul>
              )}
            </>
          )}
        </section>

        <aside className="rmd-side" aria-label="Household summary">
          {panel ? (
            <div className="rmd-tool">
              <button type="button" className="rmd-back" onClick={() => setPanel("")}><ArrowLeft size={15} aria-hidden="true" />{space.name}</button>
              {panel === "people"
                ? <ul className="rmd-people" aria-label="Roommates">{space.members.map((m) => <li key={m}><Avatar name={m} members={space.members} size={28} />{m === YOU ? "You" : m}</li>)}</ul>
                : tool}
            </div>
          ) : (
            <>
              {section !== "overview" && (
                <section>
                  <div className="rmd-sect"><h3>Your next steps</h3></div>
                  {mine.length === 0 && owed >= 0 ? <p className="rmd-none">You are caught up.</p> : <ul>{mine.slice(0, 2).map((t) => <Chore key={t.id} t={t} />)}</ul>}
                  {owed < 0 && <button type="button" className="rmd-owe" onClick={() => setSection("expenses")}>You owe {money(-owed)}</button>}
                </section>
              )}
              <section>
                <div className="rmd-sect"><h3>House activity</h3>{house && <button type="button" onClick={onChat}>View all</button>}</div>
                {news.length === 0 ? <p className="rmd-none">Nothing yet.</p> : (
                  <ul>{news.map((m) => (
                    <li key={m.id} className="rmd-news">
                      <Avatar name={m.author === YOU ? YOU : m.author} members={space.members} size={24} />
                      <span className="rmd-main"><strong>{short(m.author)}</strong><span>{previewOf(m.text ?? "")}</span></span>
                    </li>
                  ))}</ul>
                )}
              </section>
              <section>
                <div className="rmd-sect"><h3>House notes</h3><button type="button" onClick={() => setSection("notes")}>All notes</button></div>
                {space.notes.length === 0 ? <p className="rmd-none">No notes yet.</p> : (
                  <ul>{space.notes.slice(0, 3).map((n) => <li key={n.id} className="rmd-note"><strong>{n.title}</strong>{n.body && <span>{n.body}</span>}</li>)}</ul>
                )}
              </section>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
