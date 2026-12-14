import Orb from "../components/Orb";
import PersonName from "../components/PersonName";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Clock, Inbox, Plus, Send, Trash2 } from "lucide-react";
import { REQUEST_LIMIT } from "../lib/dmDb";
import ConfirmButton from "../components/ConfirmButton";
import { useChatOpenClass, useIsPhone } from "../lib/phone";
import { threadKeys } from "../lib/threadKeys";
import { AttachButton, AttachPreview, useAttachment } from "../components/Attach";
import { previewOf } from "../lib/media";
import EmojiButton from "../components/EmojiButton";
import RichText from "../components/RichText";
import { enter, slide } from "../lib/motion";
import { dmActions, dmLive, useDms } from "../lib/dms";
import SafetyMenu from "../components/SafetyMenu";
import { ensureRoom, onTyping, sendTyping } from "../lib/nudge";
import { useActiveUsers } from "../lib/active";
import { useAuth } from "../lib/auth";
import { createPortal } from "react-dom";
import { sendSample, togglePin, usePins, useSample, type Desk } from "../lib/chatDesk";
import { DetailsToggle } from "../components/ChatDesk";
import Avatar from "../components/Avatar";
import { gradientFor } from "../lib/look";

export default function Messages({ desk }: { desk?: Desk }) {
  return dmLive ? <LiveMessages desk={desk} /> : <SampleMessages desk={desk} />;
}

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** Direct messages with students on your campus. New messages show up on their own, without refreshing. */
function LiveMessages({ desk }: { desk?: Desk }) {
  const pins = usePins();
  const { threads, people, status } = useDms();
  const phone = useIsPhone();
  const [chatOpen, setChatOpen] = useState(false); // phone: false shows the list of chats, true shows one chat full screen
  const [active, setActive] = useState<string>("");
  const [text, setText] = useState("");
  const att = useAttachment();
  const [pickingHere, setPicking] = useState(false);
  const picking = desk ? desk.mode === "new-message" : pickingHere;
  const [q, setQ] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const dmInput = useRef<HTMLInputElement>(null);
  const { session } = useAuth();
  const [typingAt, setTypingAt] = useState(0);
  const [, tick] = useState(0);
  // Arriving from someone's profile ("Message") opens that conversation.
  const arrival = useLocation().state as { thread?: string; draft?: string } | null;
  const asked = arrival?.thread;
  const askedDraft = arrival?.draft; // e.g. a question about a listing, ready to send or change
  // Someone who is not your friend wrote to you: it waits under "Message requests" until you accept or delete it.
  const requests = threads.filter((t) => t.incoming);
  const regular = threads.filter((t) => !t.incoming);
  const [inRequests, setInRequests] = useState(false);
  useEffect(() => {
    if (!asked) return;
    setActive(asked); setPicking(false); setChatOpen(true); setInRequests(!!threads.find((t) => t.id === asked)?.incoming);
    if (askedDraft) { setText(askedDraft); window.setTimeout(() => dmInput.current?.focus(), 80); }
  }, [asked, askedDraft]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (inRequests && requests.length === 0) { setInRequests(false); setActive(""); } }, [inRequests, requests.length]);
  const current = desk ? (picking ? undefined : threads.find((t) => t.id === desk.id)) : threads.find((t) => t.id === active) ?? (picking ? undefined : (inRequests ? requests[0] : regular[0]));
  const shownId = current?.id ?? "";
  const inChat = !phone || chatOpen || picking;
  useChatOpenClass(phone && inChat);

  // Keep the newest message in view, and mark what you are looking at as read.
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; }, [shownId, current?.messages.length]);
  // A request is not marked read until you accept it, so a stranger cannot see "Seen" on what you have not agreed to receive.
  useEffect(() => { if (current && !current.incoming && current.unread > 0 && document.visibilityState === "visible") dmActions.markRead(current.id); }, [current?.id, current?.unread, current?.incoming]);

  // "typing…" while the other person is typing in this chat (a quiet note that fades after a few seconds).
  useEffect(() => {
    setTypingAt(0);
    if (!current) return;
    return onTyping(current.id, (uid, stopped) => { if (uid === current.otherId) setTypingAt(stopped ? 0 : Date.now()); });
  }, [current?.id, current?.otherId]); // eslint-disable-line react-hooks/exhaustive-deps
  // While a chat is open, keep its quick channel joined (a phone that slept can wake with it closed), so "typing" and new messages arrive.
  useEffect(() => {
    if (!current) return;
    const id = current.id;
    ensureRoom(id);
    const check = () => { if (document.visibilityState === "visible") ensureRoom(id); };
    const t = window.setInterval(check, 15_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", check); window.removeEventListener("online", check); };
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!typingAt) return;
    const t = setTimeout(() => tick((n) => n + 1), 5200);
    return () => clearTimeout(t);
  }, [typingAt]);
  const typing = typingAt > 0 && Date.now() - typingAt < 5000;
  // People from your conversations who have Orbit open right now.
  const onlineNow = useActiveUsers();
  // A new message ends the "typing" note, and keeps the newest thing in view.
  useEffect(() => { setTypingAt(0); }, [current?.messages.length]);
  useEffect(() => { const el = scroller.current; if (el && typing) el.scrollTop = el.scrollHeight; }, [typing]);
  const lastMine = current ? [...current.messages].reverse().find((m) => m.mine) : undefined;

  const matches = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return people.filter((p) => !needle || p.name.toLowerCase().includes(needle)).slice(0, 40);
  }, [people, q]);

  function send(e: FormEvent) {
    e.preventDefault();
    const body = att.compose(text);
    if (!current || !body.trim()) return;
    dmActions.send(current.id, body);
    if (session) sendTyping(current.id, session.user.id, true);
    setText(""); att.clear();
  }

  async function answer(accept: boolean) {
    if (!current) return;
    const ok = await dmActions.answerRequest(current.id, accept);
    if (!ok) return;
    if (accept) { setActive(current.id); setInRequests(false); } // it is a normal conversation now, and stays open
    else { setActive(""); setChatOpen(false); desk?.onOpen(""); }
  }

  async function startWith(id: string) {
    const made = await dmActions.start(id);
    if (made) { setActive(made); setPicking(false); setQ(""); desk?.onOpen(made); }
  }

  const pane = (
        <div className="convo card">
          {picking ? (
            <div className="dm-pick">
              <div className="convo-head"><div><h2>New message</h2><p className="muted">Pick someone from your campus.</p></div></div>
              <label className="field"><span className="sr">Search people</span><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" /></label>
              {matches.length === 0 ? <p className="rm-empty">{people.length === 0 ? "Nobody else from your campus has joined yet." : "No one matches that."}</p> : (
                <ul className="dm-people">
                  {matches.map((p) => <li key={p.id}><button type="button" className="thread" onClick={() => void startWith(p.id)}><strong>{p.name}</strong></button></li>)}
                </ul>
              )}
            </div>
          ) : current ? (
            <>
              {desk ? (
                <div className="convo-head">
                  <div className="cd-who"><span className="cd-face" style={{ background: gradientFor(current.name) }} aria-hidden="true"><Avatar name={current.name} id={current.otherId} size={40} /></span><div><h2><Link to={`/app/people/${current.otherId}`} className="person-link">{current.name}</Link>{onlineNow.has(current.otherId) && <Orb size={16} variant="green" poke={false} className="active-orb" />}</h2><p className="muted">{current.incoming ? "Message request" : current.waiting ? "Request sent" : onlineNow.has(current.otherId) ? "Active now" : "Direct message"}</p></div></div>
                  <div className="convo-tools"><Link className="btn" to="/app/plans?tab=free" state={{ syncWith: [current.otherId] }}><Clock size={16} aria-hidden="true" />Find a time</Link><DetailsToggle desk={desk} /></div>
                </div>
              ) : (
              <div className="convo-head"><div><h2><Link to={`/app/people/${current.otherId}`} className="person-link">{current.name}</Link>{onlineNow.has(current.otherId) && <Orb size={16} variant="green" poke={false} className="active-orb" />}</h2><p className="muted">{current.incoming ? "Message request" : current.waiting ? "Request sent" : onlineNow.has(current.otherId) ? "Active now" : "Direct message"}</p></div><div className="convo-tools"><ConfirmButton icon={<Trash2 size={14} aria-hidden="true" />} label="Remove" question="Remove this conversation from your messages? They keep their copy." confirm="Remove" onConfirm={() => { dmActions.removeConversation(current.id); setActive(""); setChatOpen(false); }} /><SafetyMenu userId={current.otherId} name={current.name} context="direct message" /></div></div>
              )}
              <div className="bubbles" ref={scroller} aria-live="polite">
                {current.messages.length === 0 && <p className="rm-empty">Say hello to {current.name}.</p>}
                {current.messages.map((m) => (
                  <motion.div key={m.id} className={"bubble-row" + (m.mine ? " mine" : "")} initial={{ opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={enter}>
                    <p className={"bubble" + (m.mine ? " mine" : "")} title={time(m.at)}><RichText text={m.text} links /></p>
                    {m === lastMine && <span className="bubble-meta">{m.seenAt ? `Seen ${time(m.seenAt)}` : time(m.at)}</span>}
                  </motion.div>
                ))}
                {typing && (
                  <div className="bubble-row typing-row" role="status" aria-label={`${current.name} is typing`}>
                    <Orb size={38} variant="violet" mood="loading" poke={false} className="typing-orb" />
                    <span className="thought" aria-hidden="true"><i className="t1" /><i className="t2" /><span className="cloud"><i /><i /><i /></span></span>
                  </div>
                )}
              </div>
              {current.incoming ? (
                <div className="req-bar" role="group" aria-label="Message request">
                  <p><strong>{current.name} is not your friend yet.</strong> They cannot see that you have read this, and you will not get alerts from them, until you accept.</p>
                  <div className="req-actions">
                    <button type="button" className="btn primary" onClick={() => void answer(true)}>Accept</button>
                    <button type="button" className="btn" onClick={() => void answer(false)}>Delete</button>
                  </div>
                  <p className="muted">Delete removes it for you and does not tell them. To stop them writing, use the menu at the top to block.</p>
                </div>
              ) : (
              <>
              {current.waiting && <p className="req-note muted">{(current.sent ?? 0) >= REQUEST_LIMIT ? `You have sent ${REQUEST_LIMIT} messages. You can send more once ${current.name} replies or accepts.` : `${current.name} is not your friend yet, so this arrives as a request. You can send ${REQUEST_LIMIT - (current.sent ?? 0)} more until they reply.`}</p>}
              <AttachPreview a={att} />
              <form className="comment-form" onSubmit={send}>
                <input ref={dmInput} aria-label="Message" value={text} onChange={(e) => { setText(e.target.value); if (session) sendTyping(current.id, session.user.id, !e.target.value); }} maxLength={2000} placeholder={`Message ${current.name}…`} />
                <EmojiButton value={text} onChange={setText} inputRef={dmInput} max={2000} />
                <AttachButton a={att} />
                <button className="btn primary" aria-label="Send" disabled={(!text.trim() && !att.has) || (!!current.waiting && (current.sent ?? 0) >= REQUEST_LIMIT)}><Send size={16} /></button>
              </form>
              </>
              )}
            </>
          ) : (
            status === "loading" ? (
              <div className="dm-empty" aria-busy="true" aria-label="Loading your messages"><div className="skeleton sk-line" /><div className="skeleton sk-line short" /><div className="skeleton sk-tile" /></div>
            ) : (
              <div className="dm-empty-note">
                <p><strong>{status === "error" ? "Messages did not load." : "No messages yet."}</strong> {status === "error" ? "Check your connection, then try again." : "Start a conversation with someone on your campus."}</p>
                {status === "error"
                  ? <button type="button" className="link-btn convo-link" onClick={() => window.location.reload()}>Try again</button>
                  : <button type="button" className="link-btn convo-link" onClick={() => setPicking(true)}>New message</button>}
              </div>
            )
          )}
        </div>
  );

  if (desk) {
    const key = current ? `d:${current.id}` : "";
    return (
      <>
        <h2 className="sr">Messages</h2>
        {pane}
        {desk.side && current && createPortal(
          <>
            <div className="cd-summary">
              <span className="cd-face cd-big" style={{ background: gradientFor(current.name) }} aria-hidden="true"><Avatar name={current.name} id={current.otherId} size={56} /></span>
              <h3>{current.name}</h3>
              <Link className="link-btn" to={`/app/people/${current.otherId}`}>View profile</Link>
            </div>
            <section>
              <h4>Plan together</h4>
              <Link className="btn" to="/app/plans?tab=free" state={{ syncWith: [current.otherId] }}><Clock size={16} aria-hidden="true" />Find a free time</Link>
            </section>
            <section className="cd-actions">
              <button type="button" className="link-btn" onClick={() => togglePin(key)}>{pins.includes(key) ? "Unpin conversation" : "Pin conversation"}</button>
              <ConfirmButton icon={<Trash2 size={14} aria-hidden="true" />} label="Remove" question="Remove this conversation from your messages? They keep their copy." confirm="Remove" onConfirm={() => { dmActions.removeConversation(current.id); desk.onOpen(""); }} />
              <SafetyMenu userId={current.otherId} name={current.name} context="direct message" />
            </section>
          </>,
          desk.side,
        )}
      </>
    );
  }

  return (
    <div className="page">
      <h2 className="sr">Messages</h2>
      {phone && inChat && <button type="button" className="chat-back-bar" onClick={() => { setChatOpen(false); setPicking(false); }}><ArrowLeft size={18} aria-hidden="true" /> Messages</button>}
      <div className={"chat" + (phone ? (inChat ? " phone-chat" : " phone-list") : "")}>
        <div className="threads" role="tablist" aria-label="Conversations" onKeyDown={threadKeys}>
          <button type="button" className="thread new" onClick={() => { setPicking((v) => !v); setActive(""); setChatOpen(true); }} aria-expanded={picking}><Plus size={16} aria-hidden="true" /><strong>New message</strong></button>
          {inRequests ? (
            <button type="button" className="thread req-back" onClick={() => { setInRequests(false); setActive(""); }}><ArrowLeft size={16} aria-hidden="true" /><strong>All messages</strong></button>
          ) : requests.length > 0 && (
            <button type="button" className="thread req-row" onClick={() => { setInRequests(true); setPicking(false); setActive(""); }}>
              <strong><Inbox size={16} aria-hidden="true" />Message requests<span className="dm-unread" aria-label={`${requests.length} waiting`}>{requests.length}</span></strong>
              <span className="muted">From people who are not your friends yet</span>
            </button>
          )}
          {(inRequests ? requests : regular).map((t) => (
            <button key={t.id} role="tab" aria-selected={!picking && t.id === shownId} className={"thread" + (!picking && t.id === shownId ? " on" : "")} data-unread={t.unread > 0 ? "" : undefined} onClick={() => { setPicking(false); setActive(t.id); setChatOpen(true); }}>
              {!picking && t.id === shownId && <motion.span layoutId="thread-indicator" className="threadpill" transition={slide} />}
              <strong><PersonName id={t.otherId} fallback={t.name} />{onlineNow.has(t.otherId) && <Orb size={14} variant="green" poke={false} className="active-orb" />}{t.unread > 0 && <span className="dm-unread" aria-label={`${t.unread} unread`}>{t.unread}</span>}</strong>
              <span className="muted">{t.messages.length ? previewOf(t.messages[t.messages.length - 1].text) : "No messages yet"}</span>
            </button>
          ))}
        </div>

        {pane}
      </div>
    </div>
  );
}

/** Demo-only conversations, stored in memory, for when there is no database. */
function SampleMessages({ desk }: { desk?: Desk }) {
  const threads = useSample();
  const pins = usePins();
  const [picked, setActive] = useState("Maya");
  const active = desk && threads[desk.id] ? desk.id : picked;
  const [text, setText] = useState("");
  const att = useAttachment();
  const [fresh, setFresh] = useState("");
  const phone = useIsPhone();
  const [chatOpen, setChatOpen] = useState(false);
  const inChat = phone && chatOpen;
  useChatOpenClass(inChat);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; }, [active, threads[active].length]);

  function send(e: FormEvent) {
    e.preventDefault();
    const t = att.compose(text).trim(); if (!t) return;
    sendSample(active, t);
    setFresh(`${active}-${threads[active].length}`);
    setText(""); att.clear();
  }

  const pane = (
        <div className="convo card">
          <div className="convo-head"><div><h2>{active}</h2><p className="muted">Sample conversation</p></div>{desk && <div className="convo-tools"><DetailsToggle desk={desk} /></div>}</div>
          <div className="bubbles" ref={scroller}>
            {threads[active].map((m, i) => {
              const isNew = fresh === `${active}-${i}`;
              return <motion.p key={`${active}-${i}`} className={"bubble" + (m.mine ? " mine" : "")} initial={isNew ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={enter}><RichText text={m.text} links /></motion.p>;
            })}
          </div>
          <AttachPreview a={att} />
          <form className="comment-form" onSubmit={send}>
            <input aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Message ${active}…`} />
            <AttachButton a={att} />
            <button className="btn primary" aria-label="Send" disabled={!text.trim() && !att.has}><Send size={16} /></button>
          </form>
        </div>
  );

  if (desk) {
    const key = `d:${active}`;
    return (
      <>
        <h2 className="sr">Messages</h2>
        {pane}
        {desk.side && createPortal(
          <>
            <div className="cd-summary"><span className="cd-face cd-big" style={{ background: gradientFor(active) }} aria-hidden="true"><Avatar name={active} size={56} /></span><h3>{active}</h3><p className="muted">Sample conversation</p></div>
            <section className="cd-actions"><button type="button" className="link-btn" onClick={() => togglePin(key)}>{pins.includes(key) ? "Unpin conversation" : "Pin conversation"}</button></section>
          </>,
          desk.side,
        )}
      </>
    );
  }

  return (
    <div className="page">
      <h2 className="sr">Messages</h2>
      {inChat && <button type="button" className="chat-back-bar" onClick={() => setChatOpen(false)}><ArrowLeft size={18} aria-hidden="true" /> Messages</button>}
      <div className={"chat" + (phone ? (inChat ? " phone-chat" : " phone-list") : "")}>
        <div className="threads" role="tablist" aria-label="Conversations" onKeyDown={threadKeys}>
          {Object.keys(threads).map((n) => (
            <button key={n} role="tab" aria-selected={n === active} className={"thread" + (n === active ? " on" : "")} onClick={() => { setActive(n); setChatOpen(true); }}>
              {n === active && <motion.span layoutId="thread-indicator" className="threadpill" transition={slide} />}
              <strong>{n}</strong>
              <span className="muted">{previewOf(threads[n][threads[n].length - 1].text)}</span>
            </button>
          ))}
        </div>
        {pane}
      </div>
    </div>
  );
}
