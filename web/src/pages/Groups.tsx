import { siteUrl } from "../lib/siteUrl";
import IconChooser from "../components/IconChooser";
import ClubGlyph from "../components/ClubGlyph";
import { AttachButton, AttachPreview, useAttachment } from "../components/Attach";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, CalendarPlus, ChevronUp, Clock, Copy, House, KeyRound, MoreHorizontal, Plus, Send, UserPlus, Users } from "lucide-react";
import ConfirmButton from "../components/ConfirmButton";
import GroupSync from "../components/GroupSync";
import { GroupMoment } from "../components/Moments";
import EmojiButton from "../components/EmojiButton";
import DateTimeField from "../components/DateTimeField";
import SuggestInput from "../components/SuggestInput";
import { useChatOpenClass, useIsPhone } from "../lib/phone";
import RichText from "../components/RichText";
import HangoutCard from "../components/HangoutCard";
import PollCard from "../components/PollCard";
import { useTimePolls } from "../lib/timePolls";
import FriendsPanel from "../components/FriendsPanel";
import GroupAddFriend from "../components/GroupAddFriend";
import AvatarStack from "../components/AvatarStack";
import MemberPicker, { everyone, usePeopleSets } from "../components/MemberPicker";
import { useFriends } from "../lib/friends";
import { hangActions, hangLive, isVisible, useHang, useHangStatus, YOU } from "../lib/hangouts";
import { clashesWith } from "../lib/myBusy";
import { busyInputNow } from "../lib/useMyBusy";
import { threadKeys } from "../lib/threadKeys";
import { notice } from "../lib/notice";
import { useMapPlaces } from "../lib/mapPlaces";
import { enter, slide } from "../lib/motion";
import { useSpace } from "../lib/roommates";
import { createPortal } from "react-dom";
import { togglePin, usePins, type Desk } from "../lib/chatDesk";
import { DetailsToggle } from "../components/ChatDesk";
import Avatar from "../components/Avatar";
import { gradientFor } from "../lib/look";

export default function Groups({ desk }: { desk?: Desk }) {
  const pins = usePins();
  // the row of group actions can be folded away to give the chat room; the choice is remembered on this device
  const [barOpen, setBarOpen] = useState(() => { try { return localStorage.getItem("orbit-group-bar") !== "closed"; } catch { return true; } });
  const toggleBar = () => setBarOpen((v) => { try { localStorage.setItem("orbit-group-bar", v ? "closed" : "open"); } catch { /* it still folds */ } return !v; });
  const { groups, hangouts } = useHang();
  const { polls } = useTimePolls();
  const status = useHangStatus();
  const loc = useLocation();
  const nav = useNavigate();
  const household = useSpace()?.groupId; // that group gets a way back to its chores and bills
  const { live: campusPlaces } = useMapPlaces();
  const phone = useIsPhone();
  const [paneOpen, setPaneOpen] = useState(false); // phone: false shows the list of groups, true shows one group full screen
  // Arriving from the map with a place already chosen opens the plan form with it filled in.
  const fromMap = (loc.state as { place?: string } | null)?.place;
  useEffect(() => { if (fromMap) { setPlace(fromMap); setPlanning(true); setAdding(false); setCreating(false); desk?.openDetails(true); } }, [fromMap, loc.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // A tap inside the app hands the group over in the state; a phone alert can only put it in the address.
  const asked = (loc.state as { group?: string } | null)?.group ?? new URLSearchParams(loc.search).get("group") ?? undefined;
  const known = !!asked && groups.some((g) => g.id === asked); // false until the groups have loaded
  const [activeId, setActiveId] = useState(desk?.mode === "chat" && desk.id ? desk.id : asked && groups.some((g) => g.id === asked) ? asked : groups[0]?.id ?? "");
  useEffect(() => { if (known) { setActiveId(asked!); setCreating(false); setPaneOpen(true); } }, [asked, loc.key, known]);
  const [text, setText] = useState("");
  const att = useAttachment();
  const chatInput = useRef<HTMLInputElement>(null);
  useChatOpenClass(phone && paneOpen);
  const [creating, setCreating] = useState(false);
  const [gName, setGName] = useState("");
  const [gPicked, setGPicked] = useState<string[]>([]);
  const [gExtra, setGExtra] = useState<string[]>([]);
  const [aExtra, setAExtra] = useState<string[]>([]);
  const [planning, setPlanning] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [title, setTitle] = useState("");
  const [place, setPlace] = useState("");
  const [when, setWhen] = useState("");
  const [openToCampus, setOpenToCampus] = useState(false);
  const [adding, setAdding] = useState(false);
  const [iconing, setIconing] = useState(false);
  const [joining, setJoining] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(() => !!(loc.state as { friends?: boolean } | null)?.friends);
  const { incoming: friendRequests } = useFriends();
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState("");

  /** Hangouts in this group still waiting on your answer. */
  const toAnswer = (gid: string) => hangouts.filter((h) => h.groupId === gid && isVisible(h, groups) && !h.rsvps[YOU] && new Date(h.when).getTime() > Date.now()).length;

  const scroller = useRef<HTMLDivElement>(null);
  const sets = usePeopleSets();
  const { friends: myFriends } = useFriends();
  const friendIds = new Map(myFriends.map((f) => [f.name, f.id]));
  // In the wide layout the inbox picks the group.
  useEffect(() => {
    if (!desk) return;
    setCreating(desk.mode === "new-group"); setFriendsOpen(desk.mode === "friends");
    if (desk.mode === "chat" && desk.id) setActiveId(desk.id);
  }, [desk?.mode, desk?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Another group starts with its forms closed, except the one just made, which opens on "Add people".
  const shown = useRef(activeId);
  const justMade = useRef("");
  useEffect(() => {
    if (!desk || shown.current === activeId) return;
    shown.current = activeId;
    if (justMade.current === activeId) return;
    setPlanning(false); setSyncing(false); setAdding(false); setIconing(false); setError("");
  }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps
  const group = groups.find((g) => g.id === activeId) ?? groups[0];
  const showCreate = creating || (groups.length === 0 && status !== "loading" && status !== "idle");
  const messageCount = group?.messages.length ?? 0;
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; }, [group?.id, messageCount, showCreate]);
  // The native date picker needs a "now" in its own format so it can refuse past times.
  const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  function createGroup(e: FormEvent) {
    e.preventDefault();
    const name = gName.trim();
    if (!name) { notice.show({ title: "Name your group", message: "Give the group a name so everyone knows which chat it is." }); return; }
    const members = [...new Set(gPicked.filter((m) => m && m !== YOU))];
    const made = hangActions.createGroup(name, members);
    justMade.current = made;
    setActiveId(made); desk?.onOpen(made);
    setGName(""); setGPicked([]); setGExtra([]); setCreating(false); setError("");
    if (hangLive) { setAdding(true); setPlanning(false); desk?.openDetails(true); } // show the invite code right away
  }

  const inviteLink = (code: string) => `${siteUrl()}/join/${code}`;
  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); notice.show({ icon: "pin", title: `${what} copied`, message: "Send it to the friends you want in this group.", ms: 3500 }); }
    catch { notice.show({ icon: "alert", title: "Could not copy", message: "Select it and copy it by hand." }); }
  }
  async function joinWithCode(e: FormEvent) {
    e.preventDefault();
    const c = joinCode.trim();
    if (!c) return;
    const problem = await hangActions.joinWithCode(c);
    if (problem) { notice.show({ icon: "alert", title: "That code did not work", message: problem }); return; }
    setJoinCode(""); setJoining(false);
    notice.show({ icon: "pin", title: "You are in", message: "The group is on your list.", ms: 3500 });
  }
  async function newCode() {
    if (!group) return;
    const problem = await hangActions.newCode(group.id);
    notice.show(problem ? { icon: "alert", title: "Could not change the code", message: problem } : { icon: "pin", title: "New code made", message: "The old code no longer works.", ms: 3500 });
  }

  function send(e: FormEvent) {
    e.preventDefault();
    const t = att.compose(text).trim();
    if (!group || !t) return;
    hangActions.send(group.id, t);
    setText(""); att.clear();
  }

  function plan(e: FormEvent) {
    e.preventDefault();
    if (!group) return;
    if (!title.trim() || !place.trim() || !when) { notice.show({ title: "Almost there", message: "Add a title, a place and a time so your friends know what they are saying yes to." }); return; }
    const iso = new Date(when).toISOString();
    if (new Date(iso).getTime() < Date.now()) { notice.show({ icon: "calendar", title: "That time has passed", message: "Pick a time that is still ahead of you." }); return; }
    const clash = clashesWith(busyInputNow(), new Date(iso))[0];
    if (clash) {
      const at = clash.start;
      notice.show({
        icon: "calendar", title: "You are not free then",
        message: `"${clash.label}" is on ${at.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })} at ${at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}. Pick a different time.`,
        actions: [{ label: "See it on the calendar", onClick: () => nav("/app/plans", { state: { day: at.toDateString() } }) }],
      });
      return;
    }
    hangActions.createHangout(group.id, { title: title.trim(), place: place.trim(), when: new Date(when).toISOString(), visibility: openToCampus ? "campus" : "group" });
    setTitle(""); setPlace(""); setWhen(""); setOpenToCampus(false); setPlanning(false); setError("");
  }

  const tools = group && (
    <>
            {iconing && (
              <div className="plan-form">
                <h3>Group icon</h3>
                <IconChooser value={group.icon ?? ""} name={group.name} onChange={(v) => void hangActions.setGroupIcon(group.id, v)} />
              </div>
            )}
            {syncing && (
              <div className="plan-form">
                <GroupSync key={group.id} groupId={group.id} title={`When is ${group.name} free?`} />
              </div>
            )}
            {adding && hangLive && (
              <div className="plan-form invite">
                <h3>Add people to {group.name}</h3>
                <GroupAddFriend groupId={group.id} groupName={group.name} memberNames={group.members} />
                <details className="invite-more">
                  <summary>Invite with a link instead</summary>
                  <p className="muted">Anyone who opens the link or enters the code joins {group.name}. Only share it with people you trust.</p>
                  {group.code ? (
                    <>
                      <div className="invite-actions">
                        <button type="button" className="btn" onClick={() => copy(inviteLink(group.code!), "Link")}><Copy size={16} aria-hidden="true" /> Copy link</button>
                        <button type="button" className="btn" onClick={() => copy(group.code!, "Code")}><Copy size={16} aria-hidden="true" /> Copy code <span className="invite-code-inline">{group.code}</span></button>
                        <button type="button" className="btn invite-new" onClick={newCode}>Make a new code</button>
                      </div>
                    </>
                  ) : <p className="muted" role="status">Making your code…</p>}
                </details>
              </div>
            )}
            {adding && !hangLive && (
              <div className="plan-form">
                <MemberPicker
                  label={`In ${group.name}`}
                  people={[
                    ...group.members.filter((n) => n !== YOU).map((n) => ({ id: n, name: n })),
                    ...everyone(sets).filter((p) => !group.members.includes(p.name)),
                    ...aExtra.filter((n) => !group.members.includes(n) && !everyone(sets).some((p) => p.name === n)).map((n) => ({ id: n, name: n })),
                  ]}
                  sets={sets}
                  isOn={(p) => group.members.includes(p.name)}
                  locked={(p) => group.members.includes(p.name)}
                  onToggle={(p) => { hangActions.addMembers(group.id, [p.name]); notice.show({ icon: "pin", title: `${p.name} is in ${group.name}`, message: "They can see the chat now.", ms: 3000 }); }}
                  onAddNew={(t) => { const n = t.trim().replace(/^@/, ""); hangActions.addMembers(group.id, [n]); setAExtra((l) => [...l, n]); }}
                />
              </div>
            )}
            {planning && (
              <form className="plan-form" onSubmit={plan}>
                <p className="vis-note plan-intro">A plan is for you and your friends. For a big event for the whole campus, look at Campus events in Plans.</p>
                <label className="field">What<input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Coffee break" /></label>
                <div className="field"><label htmlFor="plan-where">Where</label><SuggestInput id="plan-where" value={place} onChange={setPlace} options={campusPlaces.map((p) => p.name)} placeholder="Pick a campus place or type your own" /></div>
                <DateTimeField label="When" value={when} min={nowLocal} onChange={setWhen} />
                {error && <p className="error" role="alert">{error}</p>}
                <div className="field vis" role="radiogroup" aria-label="Who can see it">
                  <span>Who can see it</span>
                  <div className="segment">
                    <button type="button" role="radio" aria-checked={!openToCampus} onClick={() => setOpenToCampus(false)}>Just {group.name}</button>
                    <button type="button" role="radio" aria-checked={openToCampus} onClick={() => setOpenToCampus(true)}>Everyone on campus</button>
                  </div>
                  {openToCampus && <p className="vis-note">Anyone at your university will see this plan and can say yes. It is still a student plan, not an official campus event. Official events come from staff in Plans.</p>}
                </div>
                <button className="btn primary">{openToCampus ? "Share with campus" : `Share with ${group.name}`}</button>
              </form>
            )}
    </>
  );

  const pane = (
          friendsOpen && hangLive ? (
          <FriendsPanel />
        ) : showCreate ? (
          <form className="convo card" onSubmit={createGroup}>
            <div style={{ display: "grid", gap: 12, alignContent: "start" }}>
              <h2 style={{ fontSize: "1.4rem" }}>Start a group</h2>
              <label className="field">Group name<input value={gName} onChange={(e) => setGName(e.target.value)} placeholder="e.g. Coffee crew" /></label>
              {hangLive
                ? <p className="muted">After it is made, add friends by username. Only members can see the group.</p>
                : (
                  <MemberPicker
                    label="Who is in?"
                    people={[...everyone(sets), ...gExtra.filter((n) => !everyone(sets).some((p) => p.name === n)).map((n) => ({ id: n, name: n }))]}
                    sets={sets}
                    isOn={(p) => gPicked.includes(p.name)}
                    onToggle={(p) => setGPicked((l) => (l.includes(p.name) ? l.filter((x) => x !== p.name) : [...l, p.name]))}
                    onAddNew={(t) => { const n = t.trim().replace(/^@/, ""); setGExtra((l) => (l.includes(n) ? l : [...l, n])); setGPicked((l) => (l.includes(n) ? l : [...l, n])); }}
                  />
                )}
              {error && <p className="error" role="alert">{error}</p>}
              {hangLive && (joining ? (
                <div className="join-code quiet">
                  <label className="sr" htmlFor="join-code">Invite code</label>
                  <input id="join-code" autoFocus value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void joinWithCode(e as unknown as FormEvent); } }} placeholder="Invite code" maxLength={20} autoComplete="off" spellCheck={false} />
                  <button type="button" className="btn" disabled={!joinCode.trim()} onClick={(e) => void joinWithCode(e as unknown as FormEvent)}>Join</button>
                </div>
              ) : <button type="button" className="link-btn quiet-link" onClick={() => setJoining(true)}><KeyRound size={13} aria-hidden="true" /> Have an invite code?</button>)}
            </div>
            <div className="composer-row">
              {groups.length > 0 && <button type="button" className="btn" onClick={() => { setCreating(false); setError(""); desk?.onOpen(group?.id ?? ""); }}>Cancel</button>}
              <button className="btn primary">Create group</button>
            </div>
          </form>
        ) : group && (
          <div className="convo card">
            {desk ? (
              <div className="convo-head">
                <div className="cd-who"><span className="cd-face cd-square" style={{ background: gradientFor(group.name) }} aria-hidden="true"><ClubGlyph icon={group.icon} name={group.name} size={20} /></span><div><h2>{group.name}</h2><p className="muted">{group.members.length} {group.members.length === 1 ? "member" : "members"}</p></div></div>
                <div className="convo-tools"><button type="button" className="btn" onClick={() => { desk.openDetails(true); setSyncing(true); setPlanning(false); setAdding(false); }}><Clock size={16} aria-hidden="true" />Find a time</button><DetailsToggle desk={desk} /></div>
              </div>
            ) : (
              <>
            <div className="convo-head">
              <div><h2><span className="thread-mark big" aria-hidden="true"><ClubGlyph icon={group.icon} name={group.name} /></span>{group.name}</h2><div className="convo-people"><AvatarStack people={group.members.filter((m) => m !== YOU).map((m) => ({ name: m, id: group.ids?.[m] ?? friendIds.get(m) }))} max={5} size={30} expandable /><span className="muted">{group.members.length} {group.members.length === 1 ? "person" : "people"}</span></div></div>
              <button type="button" className="convo-fold" aria-expanded={barOpen} aria-label={barOpen ? "Hide group actions" : "Show group actions"} title={barOpen ? "Hide actions" : "Show actions"} onClick={toggleBar}><ChevronUp size={18} aria-hidden="true" className={barOpen ? "" : "flip"} /></button>
            </div>
            {barOpen && (
              <div className="convo-actions">
                <button type="button" className="btn" onClick={() => { setAdding((v) => !v); setPlanning(false); setSyncing(false); setIconing(false); setError(""); }} aria-expanded={adding}><UserPlus size={16} aria-hidden="true" />{hangLive ? "Add people" : "Add friends"}</button>
                <button type="button" className="btn" onClick={() => { setPlanning((v) => !v); setAdding(false); setSyncing(false); setError(""); }} aria-expanded={planning}><CalendarPlus size={16} aria-hidden="true" />Make a plan</button>
                <button type="button" className="btn" onClick={() => { setSyncing((v) => !v); setAdding(false); setPlanning(false); setError(""); }} aria-expanded={syncing}><Clock size={16} aria-hidden="true" />Find a free time</button>
                {group.id === household && <button type="button" className="btn" onClick={() => nav("/app/roommates")}><House size={16} aria-hidden="true" />Chores and bills</button>}
                <details className="convo-more">
                  <summary aria-label="More options"><MoreHorizontal size={20} aria-hidden="true" /></summary>
                  <div className="convo-menu">
                    <button type="button" className="link-btn convo-link" aria-expanded={iconing} onClick={(e) => { setIconing((v) => !v); e.currentTarget.closest("details")?.removeAttribute("open"); }}>Group icon</button>
                    {group.mine
                      ? <ConfirmButton label="Delete group" question={`Delete ${group.name} for everyone? Its chat, hangouts and invite link go too.`} confirm="Delete" onConfirm={() => { void hangActions.deleteGroup(group.id); setPaneOpen(false); }} />
                      : <ConfirmButton label="Leave group" question={`Leave ${group.name}? It leaves your list. The others keep it.`} confirm="Leave" onConfirm={() => { void hangActions.leaveGroup(group.id); setPaneOpen(false); }} />}
                  </div>
                </details>
              </div>
            )}
              </>
            )}
            {!desk && tools}
            {!desk && !syncing && !planning && !adding && <GroupMoment groupId={group.id} />}
            {group && polls.some((p) => p.groupId === group.id) && <div className="polls">{polls.filter((p) => p.groupId === group.id).map((p) => <PollCard key={p.id} poll={p} />)}</div>}
            <div className="bubbles" ref={scroller}>
              {group.messages.length === 0 && <p className="muted">No messages yet. Say hi, then plan something.</p>}
              {group.messages.map((m) => {
                const h = m.hangoutId ? hangouts.find((x) => x.id === m.hangoutId) : undefined;
                if (m.hangoutId) {
                  if (!h) return null;
                  if (h.canceled) return <p key={m.id} className="chat-note">“{h.title}” was canceled</p>;
                  return <div key={m.id} id={`hang-${h.id}`} className="chat-hang"><HangoutCard h={h} group={group.name} tone={1} plain /></div>;
                }
                return (
                  <motion.p key={m.id} title={new Date(m.at).toLocaleString()} className={"bubble" + (m.author === YOU ? " mine" : "")} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={enter}>
                    {m.author !== YOU && <strong className="who-name">{m.author}</strong>}<RichText text={m.text ?? ""} links />
                  </motion.p>
                );
              })}
            </div>
            <AttachPreview a={att} />
            <form className="comment-form" onSubmit={send}>
              <input ref={chatInput} aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Message ${group.name}…`} />
              {desk && <button type="button" className="cd-ico" aria-label="Make a plan" title="Make a plan" onClick={() => { desk.openDetails(true); setPlanning(true); setSyncing(false); setAdding(false); }}><CalendarPlus size={18} aria-hidden="true" /></button>}
              <EmojiButton value={text} onChange={setText} inputRef={chatInput} />
              <AttachButton a={att} />
              <button className="btn primary" aria-label="Send" disabled={!text.trim() && !att.has}><Send size={16} /></button>
            </form>
          </div>
        )
  );

  if (desk) {
    const key = group ? `g:${group.id}` : "";
    const busy = planning || syncing || adding || iconing;
    const upcoming = group ? hangouts.filter((h) => h.groupId === group.id && !h.canceled && new Date(h.when).getTime() > Date.now()).sort((a, b) => a.when.localeCompare(b.when)) : [];
    const only = (which: "plan" | "sync" | "add" | "icon" | "none") => { setPlanning(which === "plan"); setSyncing(which === "sync"); setAdding(which === "add"); setIconing(which === "icon"); setError(""); };
    return (
      <>
        <h2 className="sr">Groups</h2>
        {pane}
        {desk.side && group && !showCreate && !friendsOpen && createPortal(
          busy ? (
            <div className="cd-tool">
              <button type="button" className="link-btn cd-back" onClick={() => only("none")}><ArrowLeft size={15} aria-hidden="true" /> {group.name}</button>
              {tools}
            </div>
          ) : (
            <>
              <div className="cd-summary">
                <span className="cd-face cd-square cd-big" style={{ background: gradientFor(group.name) }} aria-hidden="true"><ClubGlyph icon={group.icon} name={group.name} size={28} /></span>
                <h3>{group.name}</h3>
                <p className="muted">{group.members.length} {group.members.length === 1 ? "member" : "members"} · Group chat</p>
              </div>
              <section>
                <h4>Plan together</h4>
                <button type="button" className="btn" onClick={() => only("plan")}><CalendarPlus size={16} aria-hidden="true" />Make a plan</button>
                <button type="button" className="btn" onClick={() => only("sync")}><Clock size={16} aria-hidden="true" />Find a free time</button>
                {group.id === household && <button type="button" className="btn" onClick={() => nav("/app/roommates")}><House size={16} aria-hidden="true" />Chores and bills</button>}
                <GroupMoment groupId={group.id} />
              </section>
              <section>
                <h4>Shared plans <span>{upcoming.length}</span></h4>
                {upcoming.length === 0 ? <p className="muted">No upcoming plans.</p> : upcoming.slice(0, 4).map((h) => (
                  <button key={h.id} type="button" className="cd-plan" onClick={() => document.getElementById(`hang-${h.id}`)?.scrollIntoView({ block: "nearest" })}>
                    <strong>{h.title}</strong>
                    <span>{new Date(h.when).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
                  </button>
                ))}
              </section>
              <section>
                <h4>Members <button type="button" className="link-btn" onClick={() => only("add")}>Add people</button></h4>
                <ul className="cd-members">
                  {group.members.map((m) => <li key={m}><Avatar name={m === YOU ? "You" : m} id={group.ids?.[m] ?? friendIds.get(m)} size={28} /><span>{m === YOU ? "You" : m}</span></li>)}
                </ul>
              </section>
              <section className="cd-actions">
                <button type="button" className="link-btn" onClick={() => togglePin(key)}>{pins.includes(key) ? "Unpin conversation" : "Pin conversation"}</button>
                <button type="button" className="link-btn" onClick={() => only("icon")}>Group icon</button>
                {group.mine
                  ? <ConfirmButton label="Delete group" question={`Delete ${group.name} for everyone? Its chat, hangouts and invite link go too.`} confirm="Delete" onConfirm={() => { void hangActions.deleteGroup(group.id); desk.onOpen(""); }} />
                  : <ConfirmButton label="Leave group" question={`Leave ${group.name}? It leaves your list. The others keep it.`} confirm="Leave" onConfirm={() => { void hangActions.leaveGroup(group.id); desk.onOpen(""); }} />}
              </section>
            </>
          ),
          desk.side,
        )}
      </>
    );
  }

  return (
    <div className="page">
      <h2 className="sr">Groups</h2>
      {phone && paneOpen && <button type="button" className="chat-back-bar" onClick={() => setPaneOpen(false)}><ArrowLeft size={18} aria-hidden="true" /> Groups</button>}
      <div className={"chat" + (phone ? (paneOpen ? " phone-chat" : " phone-list") : "")}>
        <div className="threads" aria-label="Your groups" onKeyDown={threadKeys}>
          {groups.map((g) => (
            <button key={g.id} className={"thread" + (g.id === group?.id && !showCreate && !friendsOpen ? " on" : "")} aria-current={g.id === group?.id && !showCreate && !friendsOpen} onClick={() => { setActiveId(g.id); setFriendsOpen(false); setCreating(false); setPlanning(false); setSyncing(false); setAdding(false); setError(""); setPaneOpen(true); }}>
              {g.id === group?.id && !showCreate && !friendsOpen && <motion.span layoutId="group-indicator" className="threadpill" transition={slide} />}
              <strong><span className="thread-mark" aria-hidden="true"><ClubGlyph icon={g.icon} name={g.name} /></span>{g.name}</strong>
              <span className="muted">{g.members.length} people{toAnswer(g.id) > 0 && <> · <span className="thread-ask">{toAnswer(g.id)} to answer</span></>}</span>
            </button>
          ))}
          <button className="thread new" onClick={() => { setCreating(true); setFriendsOpen(false); setError(""); setPaneOpen(true); }}><Plus size={16} /> New group</button>
          {hangLive && <button className="thread new" onClick={() => { setFriendsOpen(true); setCreating(false); setError(""); setPaneOpen(true); }} aria-pressed={friendsOpen}><Users size={16} /> Friends{friendRequests.length > 0 && <span className="dm-unread" aria-label={`${friendRequests.length} friend requests`}>{friendRequests.length}</span>}</button>}
        </div>

        {pane}
      </div>
    </div>
  );
}
