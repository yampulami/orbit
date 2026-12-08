import { Fragment, useEffect, useRef, useState } from "react";
import { AttachButton, AttachPreview, useAttachment } from "./Attach";
import { CornerUpLeft, Hash, Lock, Megaphone, MessageSquare, Plus, Send, Trash2, X } from "lucide-react";
import { undo } from "../lib/undo";
import type { Org } from "../lib/campusOrgs";
import { quoteText, type Message, type useClubChat } from "../lib/clubChat";
import type { Pod } from "../lib/clubPods";
import EmojiButton from "./EmojiButton";
import EmptyState from "./EmptyState";
import RichText from "./RichText";
import Avatar from "./Avatar";
import PersonLink from "./PersonLink";
import AlumBadge from "./AlumBadge";

const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const dayOf = (iso: string) => {
  const d = new Date(iso), t = new Date();
  const diff = Math.round((new Date(t.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  return diff === 0 ? "Today" : diff === 1 ? "Yesterday" : d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
};

/** A club's chat: channels down the side (or across the top on a phone), the conversation, and a box to write in. */
export default function ClubChat({ org, reviewer, chat, pods = [], focusId = "", channelId, creating = false, onPick, onCloseCreate }: { org: Org; reviewer: boolean; chat: ReturnType<typeof useClubChat>; pods?: Pod[]; focusId?: string;
  /** When the sidebar picks the channel, the chat shows it and hides its own channel list. */
  channelId?: string; creating?: boolean; onPick?: (id: string) => void; onCloseCreate?: () => void }) {
  const inClub = org.myJoin === "officer" || org.myJoin === "member";
  const canManage = org.owner || org.myPerms.includes("channels");
  const canModerate = org.myPerms.includes("moderate") || reviewer;
  const canAnnounce = org.owner || org.myPerms.includes("announce");
  // Team-only channels are for the team; the database hides them from everyone else, and so does the screen.
  // A pod's channel is for the pod's members and the team.
  const myPods = new Set(pods.filter((p) => p.mine).map((p) => p.id));
  const channels = chat.channels.filter((c) => !c.announceOnly && (!c.teamOnly || org.mine) && (!c.podId || org.mine || myPods.has(c.podId)));
  const controlled = channelId !== undefined;
  const [ownId, setOwnId] = useState(focusId);
  useEffect(() => { if (focusId) setOwnId(focusId); }, [focusId]);
  const activeId = controlled ? channelId : ownId;
  const setActiveId = (id: string) => { if (controlled) onPick?.(id); else setOwnId(id); };
  const active = channels.find((c) => c.id === activeId) ?? channels[0];
  const [text, setText] = useState("");
  const att = useAttachment();
  const [makingOwn, setMaking] = useState(false);
  const making = controlled ? creating : makingOwn;
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [teamOnly, setTeamOnly] = useState(false);
  const [error, setError] = useState("");
  const [sure, setSure] = useState(false);
  // a deleted message leaves the list at once and is really deleted a few seconds later, so it can be taken back
  const [gone, setGone] = useState<string[]>([]);
  const removeMessage = (id: string) => {
    setGone((g) => [...g, id]);
    undo.show("Message deleted", { onUndo: () => setGone((g) => g.filter((x) => x !== id)), commit: async () => { const err = await chat.actions.deleteMessage(id); if (err) throw new Error(err); } }); // if it fails, the message comes back
  };
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const msgs = active ? chat.messagesIn(active.id) : [];
  // The message being answered; it belongs to one channel, so changing channel drops it.
  const [answering, setAnswering] = useState<Message | null>(null);
  useEffect(() => { setAnswering(null); }, [active?.id]);
  const reply = answering && msgs.some((m) => m.id === answering.id) && !gone.includes(answering.id) ? answering : null;
  const mayReply = chat.canReply && !!active && (!active.announceOnly || canAnnounce);
  const [found, setFound] = useState("");
  const showOriginal = (id: string) => {
    const row = scroller.current?.querySelector(`[data-msg="${CSS.escape(id)}"]`);
    if (!row) return;
    row.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setFound(id); window.setTimeout(() => setFound((f) => (f === id ? "" : f)), 1600);
  };

  // Keep the newest message in view, and mark the channel you are looking at as read.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
    if (active && inClub && document.visibilityState === "visible") chat.actions.markRead(active.id);
  }, [active?.id, msgs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!inClub) return <section className="cc-locked"><EmptyState icon={MessageSquare} title="The chat is for members">Join {org.name} to read and write in its channels.</EmptyState></section>;
  if (!chat.ready) return <div className="skeleton sk-tile" aria-busy="true" />;
  if (channels.length === 0) return <EmptyState icon={MessageSquare} title="No chat yet">{org.status === "active" ? "Chat opens once the club is running." : "Chat opens when a coordinator approves the club."}</EmptyState>;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const t = att.compose(text);
    if (!active || !t.trim()) return;
    const to = reply;
    setText(""); att.clear(); setAnswering(null);
    const err = await chat.actions.send(active.id, t, to?.id);
    if (err) { setText(text); setAnswering(to); }
    input.current?.focus();
  }
  async function make(e: React.FormEvent) {
    e.preventDefault();
    const err = await chat.actions.createChannel(name, about, teamOnly);
    if (err) { setError(err); return; }
    setMaking(false); onCloseCreate?.(); setName(""); setAbout(""); setTeamOnly(false); setError("");
  }

  let lastDay = "", lastAuthor = "", lastAt = 0;
  return (
    <section className={"cc" + (controlled ? " solo" : "")} aria-label="Club chat">
      {!controlled && <nav className="cc-channels" aria-label="Channels">
        {channels.map((c, i) => (
          <Fragment key={c.id}>{c.podId && !channels[i - 1]?.podId && <p className="cc-group">Pods</p>}<button type="button" className={"cc-chan" + (c.id === active?.id ? " on" : "")} aria-current={c.id === active?.id} onClick={() => { setActiveId(c.id); setSure(false); }}>
            {c.teamOnly ? <Lock size={14} aria-hidden="true" /> : <Hash size={14} aria-hidden="true" />}<span>{c.name}</span>
            {c.unread > 0 && c.id !== active?.id && <b className="cc-unread" aria-label={`${c.unread} unread`}>{c.unread > 9 ? "9+" : c.unread}</b>}
          </button></Fragment>
        ))}
        {canManage && !making && <button type="button" className="cc-chan new" onClick={() => setMaking(true)}><Plus size={14} aria-hidden="true" /><span>New channel</span></button>}
      </nav>}

      <div className="cc-pane">
        {making && (
          <form className="cc-new" onSubmit={make}>
            <label className="field">Channel name<input autoFocus value={name} maxLength={30} placeholder="e.g. build-night" onChange={(e) => { setName(e.target.value); setError(""); }} /></label>
            <label className="field">What is it for? (optional)<input value={about} maxLength={120} onChange={(e) => setAbout(e.target.value)} /></label>
            <label className="check-line"><input type="checkbox" checked={teamOnly} onChange={(e) => setTeamOnly(e.target.checked)} /> Team only (only the president and people with a role can see it)</label>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="about-actions"><button className="btn primary" disabled={!name.trim()}>Create channel</button><button type="button" className="btn" onClick={() => { setMaking(false); onCloseCreate?.(); setError(""); }}>Cancel</button></div>
          </form>
        )}
        {active && (
          <>
            <header className="cc-head">
              <div><h2>{active.announceOnly ? <Megaphone size={16} aria-hidden="true" /> : active.teamOnly ? <Lock size={16} aria-hidden="true" /> : <Hash size={16} aria-hidden="true" />}{active.name}</h2>{active.description && <p className="muted">{active.description}</p>}</div>
              {canManage && !active.isDefault && !active.announceOnly && !active.podId && (sure
                ? <span className="cevent-sure"><button type="button" className="btn danger" onClick={() => { void chat.actions.deleteChannel(active.id); setActiveId(""); setSure(false); }}>Delete channel</button><button type="button" className="btn" onClick={() => setSure(false)}>Keep</button></span>
                : <button type="button" className="link-btn" aria-label={`Delete #${active.name}`} onClick={() => setSure(true)}><Trash2 size={14} aria-hidden="true" /></button>)}
            </header>
            <div className="cc-msgs" ref={scroller} role="log" aria-live="polite" aria-label={`Messages in ${active.name}`}>
              {msgs.length === 0 && <EmptyState icon={active.announceOnly ? Megaphone : MessageSquare} title={active.announceOnly ? "No announcements yet" : `Start #${active.name}`}>{active.announceOnly ? (canAnnounce ? "Post news for the whole club here." : "News from the officers shows up here.") : `Say hello. Everyone in the ${active.teamOnly ? "team" : "club"} can see this channel.`}</EmptyState>}
              {msgs.filter((m) => !gone.includes(m.id)).map((m) => {
                const day = dayOf(m.at);
                const at = new Date(m.at).getTime();
                const showDay = day !== lastDay;
                const joined = !showDay && !m.replyTo && m.authorId === lastAuthor && at - lastAt < 5 * 60_000;
                lastDay = day; lastAuthor = m.authorId; lastAt = at;
                const title = org.members.find((x) => x.id === m.authorId)?.title;
                return (
                  <div key={m.id} className="cc-row">
                    {showDay && <p className="cc-day"><span>{day}</span></p>}
                    <div data-msg={m.id} className={"cc-msg" + (joined ? " joined" : "") + (m.mine ? " mine" : "") + (found === m.id ? " found" : "")}>
                      {!joined && <PersonLink id={m.authorId} className="cf-avlink" decorative><Avatar name={m.author} id={m.authorId} size={32} /></PersonLink>}
                      <div className="cc-body">
                        {!joined && <p className="cc-meta"><PersonLink id={m.authorId} className="who-link"><strong>{m.author}</strong></PersonLink><AlumBadge id={m.authorId} />{title && <span className="cf-title-chip">{title}</span>}<span className="muted">{clock(m.at)}</span></p>}
                        {m.replyTo && (m.replyTo.author
                          ? <button type="button" className="cc-quote" aria-label={`In reply to ${m.replyTo.author}: ${m.replyTo.text}. Show it`} onClick={() => showOriginal(m.replyTo!.id)}><CornerUpLeft size={12} aria-hidden="true" /><b>{m.replyTo.author}</b><span>{m.replyTo.text}</span></button>
                          : <p className="cc-quote gone"><CornerUpLeft size={12} aria-hidden="true" /><span>{m.replyTo.text}</span></p>)}
                        <p className="cc-text"><RichText text={m.body} links /></p>
                      </div>
                      {mayReply && <button type="button" className="link-btn cc-reply" aria-label={`Reply to ${m.mine ? "your message" : m.author}`} title="Reply" onClick={() => { setAnswering(m); input.current?.focus(); }}><CornerUpLeft size={14} aria-hidden="true" /></button>}
                      {(m.mine || canModerate) && <button type="button" className="link-btn cc-del" aria-label="Delete message" onClick={() => removeMessage(m.id)}><X size={13} aria-hidden="true" /></button>}
                    </div>
                  </div>
                );
              })}
            </div>
            {active.announceOnly && !canAnnounce ? <p className="muted cc-readonly"><Megaphone size={14} aria-hidden="true" /> Only officers post here.</p> : <>{reply && <div className="cc-replying" role="status"><CornerUpLeft size={14} aria-hidden="true" /><p>Replying to <b>{reply.mine ? "yourself" : reply.author}</b><span>{quoteText(reply.body)}</span></p><button type="button" className="link-btn" aria-label="Cancel reply" onClick={() => { setAnswering(null); input.current?.focus(); }}><X size={14} aria-hidden="true" /></button></div>}<AttachPreview a={att} /><form className="cc-compose" onSubmit={send}>
              <input ref={input} aria-label={`Message #${active.name}`} value={text} maxLength={2000} placeholder={`Message #${active.name}`} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape" && reply) { e.preventDefault(); setAnswering(null); } }} />
              <EmojiButton value={text} onChange={setText} inputRef={input} max={2000} />
              <AttachButton a={att} />
              <button className="btn primary" disabled={!text.trim() && !att.has} aria-label="Send"><Send size={16} aria-hidden="true" /></button>
            </form></>}
          </>
        )}
      </div>
    </section>
  );
}
