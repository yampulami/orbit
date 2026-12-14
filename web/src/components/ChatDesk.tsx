import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { PanelRight, Plus, Search, Users } from "lucide-react";
import Avatar from "./Avatar";
import Orb from "./Orb";
import PersonName from "./PersonName";
import { useActiveUsers } from "../lib/active";
import ClubGlyph from "./ClubGlyph";
import { samplePreview, usePins, useSample, type Desk } from "../lib/chatDesk";
import { dmLive, useDms } from "../lib/dms";
import { hangLive, isVisible, useHang, YOU } from "../lib/hangouts";
import { previewOf } from "../lib/media";
import { gradientFor } from "../lib/look";
import { useFriends } from "../lib/friends";

const Messages = lazy(() => import("../pages/Messages"));
const Groups = lazy(() => import("../pages/Groups"));

const FILTERS = ["All", "Unread", "Direct", "Groups"] as const;
type Row = { key: string; id: string; group: boolean; name: string; face?: string; icon?: string; preview: string; at: string; unread: number; ask: number; request: boolean };

/** "3:05 PM" today, "Mon" this week, "Dec 2" before that. */
function when(iso: string) {
  if (!iso) return "";
  const d = new Date(iso), days = (Date.now() - d.getTime()) / 864e5;
  if (d.toDateString() === new Date().toDateString()) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toLocaleDateString([], days < 7 ? { weekday: "short" } : { month: "short", day: "numeric" });
}

/** The wide-screen Chats: one inbox for messages and groups, the conversation, and its details beside it. */
export default function ChatDesk() {
  const loc = useLocation();
  const state = loc.state as { thread?: string; group?: string; friends?: boolean; place?: string } | null;
  const query = new URLSearchParams(loc.search);
  const askedGroup = state?.group ?? query.get("group") ?? undefined;
  const wantsGroups = query.get("tab") === "groups" || !!state?.place;

  const { threads } = useDms();
  const { groups, hangouts } = useHang();
  const sample = useSample();
  const onlineNow = useActiveUsers();
  const pins = usePins();
  const { incoming: friendRequests } = useFriends();

  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState(() => (state?.thread ? `d:${state.thread}` : askedGroup ? `g:${askedGroup}` : ""));
  const [mode, setMode] = useState<Desk["mode"]>(state?.friends ? "friends" : "chat");
  const [detailsOpen, setDetailsOpen] = useState(() => { try { return localStorage.getItem("orbit-chat-details") !== "closed"; } catch { return true; } });
  const [side, setSide] = useState<HTMLElement | null>(null);
  const openDetails = (open: boolean) => { setDetailsOpen(open); try { localStorage.setItem("orbit-chat-details", open ? "open" : "closed"); } catch { /* not remembered */ } };

  // Arriving again (a notification, a profile's "Message") picks that conversation.
  useEffect(() => {
    if (state?.thread) { setPicked(`d:${state.thread}`); setMode("chat"); }
    else if (askedGroup) { setPicked(`g:${askedGroup}`); setMode("chat"); }
    else if (state?.friends) setMode("friends");
  }, [loc.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows: Row[] = [
    ...(dmLive
      ? threads.map((t): Row => {
          const last = t.messages[t.messages.length - 1];
          return { key: `d:${t.id}`, id: t.id, group: false, name: t.name, face: t.otherId, preview: last ? (last.mine ? "You: " : "") + previewOf(last.text) : "No messages yet", at: last?.at ?? "", unread: t.unread, ask: 0, request: !!t.incoming };
        })
      : Object.entries(sample).map(([name, msgs]): Row => ({ key: `d:${name}`, id: name, group: false, name, preview: samplePreview(msgs), at: "", unread: 0, ask: 0, request: false }))),
    ...groups.map((g): Row => {
      const last = g.messages[g.messages.length - 1];
      const plan = last?.hangoutId ? hangouts.find((h) => h.id === last.hangoutId) : undefined;
      const preview = !last ? `${g.members.length} people` : plan ? `Plan · ${plan.title}` : (last.author === YOU ? "You: " : `${last.author}: `) + previewOf(last.text ?? "");
      const ask = hangouts.filter((h) => h.groupId === g.id && isVisible(h, groups) && !h.rsvps[YOU] && new Date(h.when).getTime() > Date.now()).length;
      return { key: `g:${g.id}`, id: g.id, group: true, name: g.name, icon: g.icon, preview, at: last?.at ?? "", unread: 0, ask, request: false };
    }),
  ].sort((a, b) => b.at.localeCompare(a.at));

  // What is open: the picked one while it exists, otherwise the newest of the kind the address asked for.
  const fallback = rows.find((r) => !r.request && (!wantsGroups || r.group)) ?? rows.find((r) => !r.request);
  // A conversation someone asked for by name is waited for: showing another one in its place would be the wrong chat.
  const awaited = !!state?.thread && picked === `d:${state.thread}`;
  const current = rows.find((r) => r.key === picked) ?? (awaited ? undefined : fallback);

  const needle = q.trim().toLowerCase();
  const found = rows.filter((r) =>
    (!needle || `${r.name} ${r.preview}`.toLowerCase().includes(needle)) &&
    (filter !== "Unread" || r.unread > 0 || r.ask > 0) && (filter !== "Direct" || !r.group) && (filter !== "Groups" || r.group));
  const sections = [
    { label: "Message requests", rows: found.filter((r) => r.request) },
    { label: "Pinned", rows: found.filter((r) => !r.request && pins.includes(r.key)) },
    { label: "Conversations", rows: found.filter((r) => !r.request && !pins.includes(r.key)) },
  ].filter((s) => s.rows.length > 0);

  const open = (r: Row) => { setPicked(r.key); setMode("chat"); };
  const groupSide = mode === "new-group" || mode === "friends" || (mode === "chat" && !!current?.group);
  const showSide = detailsOpen && mode === "chat" && !!current;
  const desk: Desk = {
    id: current?.id ?? "",
    mode,
    onOpen: (id) => { setMode("chat"); setPicked(id ? `${groupSide ? "g" : "d"}:${id}` : ""); },
    side: showSide ? side : null,
    detailsOpen: showSide,
    openDetails,
  };

  // The workspace fills what is left of the window, so the message box stays at the bottom and nothing scrolls the page.
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    // offsetTop, not the drawn position: the page is still sliding in when this first runs.
    const fit = () => { let top = 0; for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) top += n.offsetTop; el.style.setProperty("--cd-top", `${top}px`); };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const menu = (go: () => void, e: React.MouseEvent) => { go(); e.currentTarget.closest("details")?.removeAttribute("open"); };

  return (
    <div className="chats cd" ref={root}>
      <div className={"cd-work" + (showSide ? "" : " closed")}>
        <aside className="cd-inbox" aria-label="Inbox">
        <header className="cd-top">
          <h1 className="sr">Chats</h1>
          <h2>Inbox</h2>
          <details className="cd-new">
            <summary className="btn primary"><Plus size={16} aria-hidden="true" />New chat</summary>
            <div>
              {dmLive && <button type="button" onClick={(e) => menu(() => setMode("new-message"), e)}>New message</button>}
              <button type="button" onClick={(e) => menu(() => setMode("new-group"), e)}>New group</button>
            </div>
          </details>
        </header>
          <label className="cd-search"><Search size={16} aria-hidden="true" /><span className="sr">Search conversations</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search conversations" /></label>
          <div className="cd-filters" role="group" aria-label="Show">
            {FILTERS.map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}
          </div>
          <div className="cd-list">
            {sections.map((s) => (
              <div key={s.label}>
                <h2>{s.label}</h2>
                {s.rows.map((r) => (
                  <button key={r.key} type="button" className="cd-row" aria-current={mode === "chat" && r.key === current?.key} data-unread={r.unread > 0 ? "" : undefined} onClick={() => open(r)}>
                    {r.group
                      ? <span className="cd-face cd-square" style={{ background: gradientFor(r.name) }} aria-hidden="true"><ClubGlyph icon={r.icon} name={r.name} size={20} /></span>
                      : <span className="cd-face" style={{ background: gradientFor(r.name) }} aria-hidden="true"><Avatar name={r.name} id={r.face} size={40} /></span>}
                    <span className="cd-text"><strong>{r.group ? r.name : <PersonName id={r.face} fallback={r.name} />}{!r.group && r.face && onlineNow.has(r.face) && <Orb size={14} variant="green" poke={false} className="active-orb" />}</strong><span>{r.preview}</span></span>
                    <span className="cd-meta">
                      {when(r.at)}
                      {r.unread > 0 && <b aria-label={`${r.unread} unread`}>{r.unread > 9 ? "9+" : r.unread}</b>}
                      {r.ask > 0 && <b data-ask="" aria-label={`${r.ask} plans to answer`}>{r.ask}</b>}
                    </span>
                  </button>
                ))}
              </div>
            ))}
            {sections.length === 0 && <p className="muted cd-none">{needle || filter !== "All" ? "No matching conversations." : "No conversations yet."}</p>}
          </div>
          {hangLive && (
            <button type="button" className="cd-friends" aria-pressed={mode === "friends"} onClick={() => setMode((m) => (m === "friends" ? "chat" : "friends"))}>
              <Users size={16} aria-hidden="true" />Friends{friendRequests.length > 0 && <b aria-label={`${friendRequests.length} friend requests`}>{friendRequests.length}</b>}
            </button>
          )}
        </aside>
        <section className="cd-main">
          <Suspense fallback={<div className="skeleton sk-tile" aria-busy="true" />}>
            {groupSide ? <Groups desk={desk} /> : <Messages desk={desk} />}
          </Suspense>
        </section>
        {showSide && <aside className="cd-side" ref={setSide} aria-label="Conversation details" />}
      </div>
    </div>
  );
}

/** The button in a conversation's header that opens and closes the details column. */
export function DetailsToggle({ desk }: { desk: Desk }) {
  return <button type="button" className="cd-ico" aria-pressed={desk.detailsOpen} aria-label="Conversation details" title="Conversation details" onClick={() => desk.openDetails(!desk.detailsOpen)}><PanelRight size={18} aria-hidden="true" /></button>;
}
