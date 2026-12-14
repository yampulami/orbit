import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, ChevronLeft, Lock, SlidersHorizontal, Sparkles } from "lucide-react";
import MemberPicker from "./MemberPicker";
import Dropdown from "./Dropdown";
import SuggestInput from "./SuggestInput";
import DateTimeField from "./DateTimeField";
import FreeTimePanel from "./FreeTimePanel";
import { MomentsList } from "./Moments";
import FreeNow from "./FreeNow";
import { friendActions, useFriends } from "../lib/friends";
import { forgetAvailability, loadFriendFree } from "../lib/availability";
import { timeLabel, type Person } from "../lib/freeTime";
import { dayAt, isFree, knowledgeOf, match, repeats, timeline, type Candidate, type Participant } from "../lib/planMatch";
import { parsePlan } from "../lib/planParse";
import { busyInputNow, useMyBusy } from "../lib/useMyBusy";
import { buildMyBusy, clashesWith } from "../lib/myBusy";
import { useClasses } from "../lib/classes";
import { useIsStaff } from "../lib/accountKind";
import { useMapPlaces } from "../lib/mapPlaces";
import { planWithFriends } from "../lib/groupInvite";
import { findGroupFor } from "../lib/sameGroup";
import { hangActions, useHang } from "../lib/hangouts";
import { pollActions, useTimePolls } from "../lib/timePolls";
import { haptic } from "../lib/haptics";
import { notice } from "../lib/notice";
import { supabase } from "../lib/supabase";

const RANGES = [
  { id: "today", label: "Today", from: 0, days: 1 },
  { id: "tomorrow", label: "Tomorrow", from: 1, days: 1 },
  { id: "three", label: "Next 3 days", from: 0, days: 3 },
  { id: "week", label: "This week", from: 0, days: 7 },
  { id: "twoweeks", label: "Next 2 weeks", from: 0, days: 14 },
] as const;
type RangeId = (typeof RANGES)[number]["id"];
const LENGTHS = [30, 60, 90, 120, 180];
const lengthWord = (m: number) => (m < 60 ? `${m} min` : m === 60 ? "1 hour" : `${m / 60} hours`);
const TIMES = [
  { id: "any", label: "Any time", from: 9 * 60, to: 22 * 60 },
  { id: "morning", label: "Morning", from: 8 * 60, to: 12 * 60 },
  { id: "afternoon", label: "Afternoon", from: 12 * 60, to: 17 * 60 },
  { id: "evening", label: "Evening", from: 17 * 60, to: 22 * 60 },
] as const;
type TimeId = (typeof TIMES)[number]["id"];
const KINDS = [
  { id: "hangout", label: "Hangout", title: "Hang out" },
  { id: "study", label: "Study", title: "Study together" },
  { id: "meal", label: "Meal", title: "Grab food" },
  { id: "club", label: "Club", title: "Club meeting" },
] as const;
type KindId = (typeof KINDS)[number]["id"];

/** What survives leaving the page and coming back. */
type Draft = { picked: string[]; optional: string[]; range: RangeId; duration: number; time: TimeId; kind: KindId; title: string; place: string; buffer: boolean; maybes: boolean };
const BLANK: Draft = { picked: [], optional: [], range: "week", duration: 60, time: "any", kind: "hangout", title: "", place: "", buffer: false, maybes: true };
const KEY = "orbit-find-draft";
const readDraft = (): Draft => { try { return { ...BLANK, ...(JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Partial<Draft>) }; } catch { return BLANK; } };

const clock = (d: Date) => timeLabel(d.getHours() * 60 + d.getMinutes());
const dayWord = (d: Date, now: Date) => {
  const n = Math.round((dayAt(d, 0).getTime() - dayAt(now, 0).getTime()) / 86400000);
  return n === 0 ? "Today" : n === 1 ? "Tomorrow" : d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
};
const first = (n: string) => n.split(" ")[0];
const listOf = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const are = (names: string[]) => (names.length === 1 && names[0] !== "You" ? "is" : "are");
const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
type Span = [number, number];
const spanWords = (spans: Span[]) => (spans.length ? spans.map(([s, e]) => `${timeLabel(s)} to ${timeLabel(e)}`).join(", ") : "no open time");

type View = "times" | "week" | "people";
const VIEWS: [View, string][] = [["times", "Suggested times"], ["week", "Weekly overview"], ["people", "Compare people"]];
/** The rows of the weekly overview: two hours each. */
const GRID_HOURS = Array.from({ length: 7 }, (_, i) => (8 + i * 2) * 60);

/** Meet up: pick people, see the windows you share (or who is free now), review, then send. Nothing is sent before the last button. */
export default function FindTime({ preselect, status: askStatus = false }: { preselect?: string[]; /** Open the status form. */ status?: boolean }) {
  const { friends } = useFriends();
  const { groups } = useHang();
  const nav = useNavigate();
  const classes = useClasses();
  const staff = useIsStaff();
  const { live: places } = useMapPlaces();
  const [now, setNow] = useState(() => new Date());
  const { me: mine, input } = useMyBusy(now);
  const [d, setD] = useState<Draft>(() => ({ ...readDraft(), ...(preselect?.length ? { picked: preselect } : {}) }));
  const set = (next: Partial<Draft>) => setD((x) => ({ ...x, ...next }));
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(d)); } catch { /* ignore */ } }, [d]);

  const [more, setMore] = useState(false);
  const [view, setView] = useState<View>("times");
  const [composing, setComposing] = useState(askStatus);
  const [slot, setSlot] = useState<{ id: string; start: number } | null>(null);
  const [custom, setCustom] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [ballot, setBallot] = useState<number[] | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState("");
  const [words, setWords] = useState("");
  const [online, setOnline] = useState(() => navigator.onLine);
  const [later, setLater] = useState(() => { try { return sessionStorage.getItem("orbit-find-later") === "1"; } catch { return false; } });
  const { available: voting } = useTimePolls();
  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    window.addEventListener("online", on); window.addEventListener("offline", on);
    const tick = window.setInterval(() => setNow(new Date()), 60000);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", on); window.clearInterval(tick); };
  }, []);

  const everyone = useMemo(() => friends.slice(0, 60), [friends]);
  const everyoneKey = everyone.map((f) => f.id).join(",");
  const [shared, setShared] = useState<{ key: string; people: Person[] }>({ key: "", people: [] });
  useEffect(() => {
    let alive = true;
    if (!everyoneKey) return;
    void loadFriendFree(everyone).then((r) => { if (alive) setShared({ key: everyoneKey, people: r.sharing }); });
    return () => { alive = false; };
  }, [everyoneKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const loaded = !everyoneKey || shared.key === everyoneKey;

  const chosen = useMemo(() => friends.filter((f) => d.picked.includes(f.id)), [friends, d.picked]);
  const me: Person = useMemo(() => (d.maybes ? mine : buildMyBusy(input, now, 15, false)), [d.maybes, mine, input, now]);
  const who: Participant[] = useMemo(() => [
    { id: "me", name: "You", state: "known", required: true, person: me },
    ...chosen.map((f): Participant => {
      const p = shared.people.find((x) => x.id === f.id);
      return { id: f.id, name: first(f.name), state: knowledgeOf(p), required: !d.optional.includes(f.id), person: p };
    }),
  ], [me, chosen, shared.people, d.optional]);

  const range = RANGES.find((r) => r.id === d.range) ?? RANGES[3];
  const time = TIMES.find((t) => t.id === d.time) ?? TIMES[0];
  const ready = chosen.length > 0 && loaded;
  const results = useMemo(
    () => (ready ? match(who, now, { fromDay: range.from, days: range.days, duration: d.duration, earliest: time.from, latest: time.to, buffer: d.buffer ? 15 : 0, max: 5 }) : []),
    [ready, who, now, range, d.duration, time, d.buffer],
  );

  // Changing who, when or how long drops the chosen time. The activity and place stay.
  const inputsOf = (x: Draft) => [x.picked.join(), x.optional.join(), x.range, x.duration, x.time, x.buffer, x.maybes].join("|");
  const inputs = inputsOf(d);
  const before = useRef(inputs);
  useEffect(() => {
    if (before.current === inputs) return;
    before.current = inputs;
    setSlot(null); setReviewing(false); setBallot(null); setCustom(""); setError(""); setStale("");
  }, [inputs]);

  const picked: Candidate | undefined = results.find((r) => r.id === slot?.id) ?? results[0];
  // Three at first, so the column stays about as tall as the screen. A chosen time is never folded away.
  const [allTimes, setAllTimes] = useState(false);
  const listed = allTimes || ballot ? results : results.filter((r, i) => i < 3 || r.id === picked?.id);
  const start: Date | null = !ready ? null : custom ? new Date(custom) : slot && picked && slot.id === picked.id ? new Date(slot.start) : picked?.start ?? null;
  const end = start ? new Date(start.getTime() + d.duration * 60000) : null;
  const past = !!start && start.getTime() < now.getTime();
  const busyThen = start ? who.filter((w) => w.state === "known" && w.person && !isFree(w.person, start, d.duration)).map((w) => w.name) : [];
  const unknown = who.filter((w) => w.state !== "known");
  const day = start ?? dayAt(now, range.from);
  const lane = { from: 8 * 60, to: 22 * 60 };
  const line = timeline(who, day, lane.from, lane.to);
  const week = Array.from({ length: 7 }, (_, i) => dayAt(now, i));
  /** The best start inside a two hour row: most people free, so a time in between is not missed. */
  const cell = (on: Date, hour: number) => {
    let best: { at: Date; free: number } | null = null;
    for (let m = 0; m < 120; m += 15) {
      const at = new Date(on.getFullYear(), on.getMonth(), on.getDate(), 0, hour + m);
      if (at.getTime() < now.getTime() || hour + m + d.duration > 22 * 60) continue;
      const free = who.filter((w) => w.state === "known" && w.person && isFree(w.person, at, d.duration)).length;
      if (!best || free > best.free) best = { at, free };
    }
    return best;
  };
  const choose = (at: Date) => { setCustom(toLocalInput(at)); setSlot(null); setError(""); };
  const review = () => { setReviewing(true); setError(""); };
  const at = (on: Date, minute: number) => new Date(on.getFullYear(), on.getMonth(), on.getDate(), 0, minute);
  /** Who is known to be free at a time, in words: unknown is never counted as free. */
  const summary = (when: Date) => {
    const known = who.filter((w) => w.state === "known" && w.person);
    const free = known.filter((w) => isFree(w.person!, when, d.duration)).length;
    if (free === who.length) return `Everyone available · ${free} people`;
    return `${free}/${who.length} available${known.length > free ? ` · ${known.length - free} busy` : ""}${who.length > known.length ? ` · ${who.length - known.length} unknown` : ""}`;
  };

  /** Inviting someone who is free now: a plan with them in the next few minutes, ready to read over and send. */
  const invite = (id: string, doing: string) => {
    const soon = new Date(Math.ceil((Date.now() + 5 * 60000) / (15 * 60000)) * 15 * 60000);
    const next: Draft = { ...d, picked: [id], title: doing === "Something else" ? "" : doing };
    before.current = inputsOf(next); // this change brings its own time, so nothing is cleared
    setD(next); setCustom(toLocalInput(soon)); setSlot(null); setBallot(null); setStale(""); review();
  };

  const toggle = (id: string) => { haptic("select"); set({ picked: d.picked.includes(id) ? d.picked.filter((x) => x !== id) : [...d.picked, id].slice(0, 8) }); };

  /** Whether a friend's open hours can be seen, never guessing that an empty schedule means free. */
  const status = (id: string): string => {
    if (!loaded) return "…";
    const k = knowledgeOf(shared.people.find((x) => x.id === id));
    return k === "hidden" ? "Not shared" : k === "unknown" ? "No schedule" : "Shared";
  };

  // The typed line becomes a search you can see before it runs.
  const nameOfFriend = (id: string) => friends.find((f) => f.id === id)?.name ?? "Someone";
  const inWords = (p: ReturnType<typeof parsePlan>) => [
    p.ids.length ? `With ${listOf(p.ids.map((i) => first(nameOfFriend(i))))}` : null,
    p.when ? RANGES.find((r) => r.id === p.when)?.label : null,
    p.duration ? lengthWord(p.duration) : null,
    p.kind ? KINDS.find((k) => k.id === p.kind)?.label : null,
  ].filter(Boolean).join(" · ");
  const parsed = words.trim().length > 3 ? parsePlan(words, friends) : null;
  const parsedWords = parsed ? inWords(parsed) : "";
  // friends whose hours can be seen make the better example
  const example = `find an hour to study with ${listOf([...friends].sort((a, b) => Number(status(b.id) === "Shared") - Number(status(a.id) === "Shared")).slice(0, 2).map((f) => first(f.name)))} this week`;
  /** Runs what was typed, or the example on an empty bar, and always says what happened. */
  function applyParsed() {
    const asked = parsePlan(words.trim() || example, friends);
    const said = inWords(asked);
    if (!said) {
      if (!asked.unclear.length) notice.show({ icon: "calendar", title: "Omega didn’t catch that", message: "Name a friend, a day or a length, like “an hour with Cam tomorrow”.", ms: 5000 });
      return;
    }
    const next: Partial<Draft> = {};
    if (asked.ids.length) next.picked = asked.ids.slice(0, 8);
    if (asked.when) next.range = asked.when;
    if (asked.duration) next.duration = LENGTHS.reduce((a, b) => (Math.abs(b - asked.duration!) < Math.abs(a - asked.duration!) ? b : a));
    if (asked.kind) next.kind = asked.kind;
    set(next);
    setWords(""); setView("times"); setReviewing(false); setBallot(null);
    haptic("select");
    notice.show({ icon: "calendar", title: "Times updated", message: said, ms: 4000 });
  }

  const kind = KINDS.find((k) => k.id === d.kind) ?? KINDS[0];
  const title = d.title.trim() || kind.title;
  const invitees = chosen.map((f) => first(f.name));
  const theirs = findGroupFor(groups, chosen);

  async function send() {
    if (!start || sending) return;
    setError("");
    if (!navigator.onLine) { setError("You’re offline. Your draft is saved; send it when you’re back."); return; }
    const clash = clashesWith(busyInputNow(), start, d.duration)[0];
    if (clash) { setError(`You already have "${clash.label}" at that time. Pick another.`); return; }
    setSending(true);
    // Things change while you read, so look again before anything goes out. A second tap sends anyway.
    if (!stale) {
      forgetAvailability();
      const fresh = await loadFriendFree(everyone).catch(() => null);
      if (fresh) {
        setShared({ key: everyoneKey, people: fresh.sharing });
        const nowBusy = chosen.filter((f) => {
          const p = fresh.sharing.find((x) => x.id === f.id);
          return knowledgeOf(p) === "known" && !isFree(p!, start, d.duration) && !busyThen.includes(first(f.name));
        }).map((f) => first(f.name));
        if (nowBusy.length) { setSending(false); setStale(`${listOf(nowBusy)} just became busy then. Pick another time, or send it anyway.`); return; }
      }
    }
    const out = await planWithFriends({ friends: chosen, hangout: { title, place: d.place.trim() || "Pick a spot", when: toLocalInput(start), len: d.duration } });
    setSending(false);
    if (out.error) { setError(out.error); return; }
    haptic("success");
    const made = !out.reused;
    notice.show({
      icon: "calendar", title: `Invited ${listOf(invitees)}`, ms: 8000, message: "They can say yes or no in the group chat. Nobody is confirmed yet.",
      actions: [{ label: "Undo", onClick: () => { if (made) void hangActions.deleteGroup(out.id); else if (out.hangoutId) hangActions.setCanceled(out.hangoutId, true); } }],
    });
    try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
    nav("/app/chats?tab=groups", { state: { group: out.id } });
  }

  async function sendVote() {
    if (!ballot || ballot.length < 2 || sending) return;
    setSending(true); setError("");
    const options = [...ballot].sort((a, b) => a - b).map((t) => new Date(t));
    const group = await planWithFriends({ friends: chosen, about: "and vote on a time" });
    if (group.error) { setSending(false); setError(group.error); return; }
    const problem = await pollActions.ask(group.id, { title, place: d.place.trim() || "Pick a spot", minutes: d.duration, options });
    setSending(false);
    if (problem) { setError(problem); return; }
    hangActions.send(group.id, `Vote on a time for ${title.toLowerCase()}: ${options.map((o) => `${dayWord(o, now)} ${clock(o)}`).join(", ")}`);
    haptic("success");
    notice.show({ icon: "calendar", title: "Vote sent", message: "Lock a time in from the group chat.", ms: 4500 });
    nav("/app/chats?tab=groups", { state: { group: group.id } });
  }

  const dismiss = () => { setLater(true); try { sessionStorage.setItem("orbit-find-later", "1"); } catch { /* ignore */ } };
  const pct = (m: number) => ((m - lane.from) / (lane.to - lane.from)) * 100;
  const bar = (spans: Span[], cls: string) => spans.map(([s, e]) => <i key={s} className={cls} style={{ left: `${pct(s)}%`, width: `${pct(e) - pct(s)}%` }} />);
  const startMin = start ? start.getHours() * 60 + start.getMinutes() : 0;

  const panel = reviewing && start && end ? (
      <div className="ftw-review">
        <button type="button" className="link-btn ftw-back" onClick={() => { setReviewing(false); setStale(""); setError(""); }}><ChevronLeft size={16} aria-hidden="true" /> Back</button>
        <header><h3>Review plan</h3><p className="muted">Nothing has been sent yet.</p></header>
        <label className="ftw-field">Activity<input value={d.title} placeholder={kind.title} maxLength={60} onChange={(e) => set({ title: e.target.value })} /></label>
        <div className="ftw-fact"><span>When</span><b>{dayWord(start, now)}, {clock(start)} to {clock(end)}</b><small>{zone()}</small></div>
        <div className="ftw-field"><label htmlFor="ftw-where">Where, or an online link</label><SuggestInput id="ftw-where" value={d.place} onChange={(v) => set({ place: v.slice(0, 120) })} options={places.filter((p) => p.category !== "transit").map((p) => p.name)} placeholder="Pick a spot later" /></div>
        <div className="ftw-fact"><span>Invite</span><b>{listOf(invitees)}</b><small>{theirs ? `In ${theirs.name}` : "Starts a group chat"}</small></div>
        {(busyThen.length > 0 || unknown.length > 0) && (
          <ul className="ftw-warn">
            {busyThen.length > 0 && <li>{listOf(busyThen)} {are(busyThen)} busy then.</li>}
            {unknown.length > 0 && <li>Orbit doesn’t know if {listOf(unknown.map((u) => u.name))} {unknown.length === 1 ? "is" : "are"} free. The invite asks them.</li>}
          </ul>
        )}
        {stale && <p className="ftw-warn" role="alert">{stale}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="button" className="btn primary" disabled={sending || past || !online} onClick={() => void send()}>
          {sending ? "Sending…" : stale ? "Send anyway" : `Send ${invitees.length} ${invitees.length === 1 ? "invitation" : "invitations"}`}
        </button>
        {past && <p className="muted">That time has passed.</p>}
      </div>
  ) : null;

  return (
    <div className="ftw mu">
      <header className="ftw-head">
        <div><h2>Meet up with friends</h2><p className="muted">Find a shared time or get together spontaneously.</p></div>
        <FreeTimePanel />
      </header>

      {!online && <p className="ftw-notice" role="status">You’re offline. These times may be out of date.</p>}
      {!later && classes.length === 0 && (
        <p className="ftw-notice">
          <span>{staff ? "Add work hours for better matches." : "Add your classes for better matches."}</span>
          <Link to="/app/plans?classes=1">{staff ? "Add work hours" : "Add classes"}</Link>
          <button type="button" className="link-btn" onClick={dismiss}>Later</button>
        </p>
      )}

      {friends.length > 0 && (
        <div className="mu-ask">
          <label className="ftw-say">
            <Sparkles size={17} aria-hidden="true" />
            <span className="sr">Describe the plan</span>
            <input value={words} placeholder={`Ask Omega: ${example}`} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") applyParsed(); }} />
            <button type="button" className="btn sm" onClick={applyParsed}>Find a time <ArrowRight size={15} aria-hidden="true" /></button>
          </label>
          {parsed && (
            <div className="ftw-parsed" role="status">
              <span>{parsedWords || "Name a friend, a day or a length."}</span>
              {parsed.unclear.map((u) => (
                <span key={u.word}>Which {u.word}? {u.ids.map((i) => <button key={i} type="button" className="link-btn" onClick={() => { set({ picked: [...new Set([...d.picked, ...parsed.ids, i])] }); setWords(""); }}>{nameOfFriend(i)}</button>)}</span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="ftw-cols">
        <div className="ftw-main">
          {friends.length === 0 ? (
            <div className="ftw-empty">
              <b>Add a friend first</b>
              <p className="muted">Then pick them here and Orbit shows the hours you both have open.</p>
              <FriendNudge />
            </div>
          ) : (
            <>
              <div className="mu-who">
                <MemberPicker label="Who’s coming?" people={friends} directory max={7} isOn={(p) => d.picked.includes(p.id)} onToggle={(p) => toggle(p.id)} sub={(p) => status(p.id)} />
                {chosen.length > 0 && <p><button type="button" className="link-btn" onClick={() => set({ picked: [] })}>Clear</button></p>}
              </div>

              <div className="ftw-filters" role="group" aria-label="What you are looking for">
                <Dropdown className="fit" label="When" value={d.range} onChange={(v) => set({ range: v })} options={RANGES.map((r) => ({ value: r.id as RangeId, label: r.label }))} />
                <Dropdown className="fit" label="How long" value={d.duration} onChange={(v) => set({ duration: v })} options={LENGTHS.map((m) => ({ value: m, label: lengthWord(m) }))} />
                <Dropdown className="fit" label="Time of day" value={d.time} onChange={(v) => set({ time: v })} options={TIMES.map((t) => ({ value: t.id as TimeId, label: t.label }))} />
                <button type="button" className="ftw-more" aria-expanded={more} onClick={() => setMore((v) => !v)}><SlidersHorizontal size={15} aria-hidden="true" /> More filters</button>
                {more && (
                  <div className="ftw-morebox">
                    <div><span>Activity</span>{KINDS.map((k) => <button key={k.id} type="button" className="fat-opt" aria-pressed={d.kind === k.id} onClick={() => set({ kind: k.id })}>{k.label}</button>)}</div>
                    {chosen.length > 0 && (
                      <div><span>Must come</span>{chosen.map((f) => {
                        const must = !d.optional.includes(f.id);
                        return <button key={f.id} type="button" className="fat-opt" aria-pressed={must} onClick={() => set({ optional: must ? [...d.optional, f.id] : d.optional.filter((x) => x !== f.id) })}>{first(f.name)}</button>;
                      })}</div>
                    )}
                    <div><span>Also</span>
                      <button type="button" className="fat-opt" aria-pressed={d.buffer} onClick={() => set({ buffer: !d.buffer })}>15 min gaps</button>
                      <button type="button" className="fat-opt" aria-pressed={d.maybes} onClick={() => set({ maybes: !d.maybes })}>My maybes are busy</button>
                    </div>
                  </div>
                )}
              </div>
              <section className="mu-work" aria-label="Group scheduling">
                <header className="mu-title">
                  <h3>Group scheduling</h3>
                  <span>{week[0].toLocaleDateString(undefined, { month: "long", day: "numeric" })} – {week[6].toLocaleDateString(undefined, { month: "long", day: "numeric" })}</span>
                </header>
                <div className="mu-views" role="tablist" aria-label="How to look">
                  {VIEWS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => { setView(id); if (id !== "times") setBallot(null); }}>{label}</button>)}
                </div>
                <div className="mu-body" role="tabpanel">
                  {chosen.length === 0 && <p className="muted">Select at least one friend to compare availability.</p>}
                  {chosen.length > 0 && !loaded && <p className="muted">Checking when they’re free…</p>}

                  {ready && view === "times" && (
                    <>
                      {results.length > 0 && <p className="muted">{ballot ? "Pick 2 to 6 times to vote on." : results[0].bucket === "confirm" ? "No complete match. These options need confirmation." : "Matching times for everyone."}</p>}
                      {results.length > 0 && (
                        <ul className="mu-slots">
                          {listed.map((c, i) => {
                            const t = c.start.getTime();
                            const on = !!ballot?.includes(t);
                            const last = c.starts[c.starts.length - 1] ?? c.start;
                            const until = new Date(last.getTime() + d.duration * 60000);
                            const open = c.starts.length > 1 ? ` · Open until ${clock(until)}` : "";
                            return (
                              <li key={c.id}>
                                <span className="mu-date">{c.start.toLocaleDateString(undefined, { weekday: "short" })}<b>{c.start.getDate()}</b></span>
                                <div>
                                  {i === 0 && c.bucket !== "confirm" && <em>Best match</em>}
                                  <b>{clock(c.start)} – {clock(new Date(t + d.duration * 60000))}</b>
                                  <small data-all={c.free.length === who.length ? "" : undefined}>{c.bucket === "confirm" ? `Needs confirmation · ${c.unknown.length} unknown` : summary(c.start)}{open}</small>
                                </div>
                                {ballot
                                  ? <button type="button" className={on ? "btn sm primary" : "btn sm"} aria-pressed={on} onClick={() => setBallot(on ? ballot.filter((x) => x !== t) : [...ballot, t].slice(0, 6))}>{on ? "Picked" : "Pick"}</button>
                                  : <button type="button" className={i === 0 ? "btn sm primary" : "btn sm"} onClick={() => { setSlot({ id: c.id, start: t }); setCustom(""); review(); }}>Make a plan</button>}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      {results.length === 0 && (
                        <div className="ftw-none">
                          <p><b>No matching windows.</b></p>
                          {d.range !== "twoweeks" && <button type="button" className="btn sm" onClick={() => set({ range: d.range === "week" ? "twoweeks" : "week" })}>Look further ahead</button>}
                          {d.duration > 30 && <button type="button" className="btn sm" onClick={() => set({ duration: d.duration > 60 ? 60 : 30 })}>Shorten to {d.duration > 60 ? "1 hour" : "30 min"}</button>}
                          {d.time !== "any" && <button type="button" className="btn sm" onClick={() => set({ time: "any" })}>Any time of day</button>}
                          {chosen.filter((f) => !d.optional.includes(f.id)).map((f) => <button key={f.id} type="button" className="btn sm" onClick={() => set({ optional: [...d.optional, f.id] })}>Make {first(f.name)} optional</button>)}
                        </div>
                      )}
                      <div className="mu-foot">
                        {!ballot && results.length > 3 && <button type="button" className="link-btn" aria-expanded={allTimes} onClick={() => setAllTimes((v) => !v)}>{allTimes ? "Show fewer" : "Show more times ↓"}</button>}
                        {!ballot && d.range === "twoweeks" && start && <span className="muted">Weekly at this time works {repeats(who, start, d.duration)} of the next 4 weeks.</span>}
                        {!ballot && voting && results.length > 1 && <button type="button" className="btn sm mu-end" onClick={() => setBallot(results.slice(0, 3).map((r) => r.start.getTime()))}>Create availability poll</button>}
                        {ballot && (
                          <>
                            <button type="button" className="link-btn mu-end" onClick={() => setBallot(null)}>Cancel poll</button>
                            <button type="button" className="btn sm primary" disabled={ballot.length < 2 || sending} onClick={() => void sendVote()}>{sending ? "Sending…" : "Send vote"}</button>
                          </>
                        )}
                      </div>
                      {error && !reviewing && <p className="error" role="alert">{error}</p>}
                    </>
                  )}

                  {ready && view === "week" && (
                    <>
                      <p className="muted">Choose a time to inspect availability. Each cell evaluates the selected meeting duration.</p>
                      <table className="mu-grid">
                        <caption className="sr">How many of the {who.length} people are known to be free, by time and day</caption>
                        <thead><tr><td />{week.map((on) => (
                          <th key={on.toDateString()} scope="col" data-on={start && start.toDateString() === on.toDateString() ? "" : undefined}>
                            {on.toLocaleDateString(undefined, { weekday: "short" })}<b>{on.getDate()}</b>
                          </th>
                        ))}</tr></thead>
                        <tbody>{GRID_HOURS.map((m) => (
                          <tr key={m}>
                            <th scope="row">{timeLabel(m).replace(":00", "")}</th>
                            {week.map((on) => {
                              const c = cell(on, m);
                              if (!c) return <td key={on.toDateString()}><span>—</span></td>;
                              const sel = !!start && start.getTime() === c.at.getTime();
                              const kind = c.free === who.length ? "all" : unknown.length ? "unknown" : c.free > 1 ? "partial" : undefined;
                              return <td key={on.toDateString()}><button type="button" data-n={kind} aria-pressed={sel} aria-label={`${dayWord(c.at, now)} ${clock(c.at)}: ${summary(c.at)}`} title={`${clock(c.at)} · ${summary(c.at)}`} onClick={() => choose(c.at)}>{c.free}/{who.length}</button></td>;
                            })}
                          </tr>
                        ))}</tbody>
                      </table>
                      <div className="mu-legend" aria-hidden="true"><span><i data-n="all" />Everyone</span><span><i data-n="partial" />Partial</span><span><i />Low overlap</span><span><i data-n="unknown" />Unknown</span></div>
                    </>
                  )}

                  {ready && view === "people" && (
                    <>
                      <div className="mu-compare-top">
                        <p className="muted">Only shared open hours are shown. No calendar titles or locations.</p>
                        <Dropdown className="fit" label="Compare day" value={day.toDateString()} onChange={(v) => choose(at(new Date(v), start ? startMin : 12 * 60))} options={week.map((on) => ({ value: on.toDateString(), label: `${on.toLocaleDateString(undefined, { weekday: "short" })} ${on.getDate()}` }))} />
                      </div>
                      <div className="mu-axis" aria-hidden="true"><span /><div>{[8, 10, 12, 14, 16, 18, 20, 22].map((h) => <span key={h}>{timeLabel(h * 60).replace(":00", "")}</span>)}</div></div>
                      {[...line.rows, { id: "all", name: "Everyone", state: "known" as const, free: line.everyone }].map((r) => {
                        const w = who.find((x) => x.id === r.id);
                        const word = r.id === "all" ? "" : r.state !== "known" ? (r.state === "hidden" ? "Not shared" : "Unknown") : start && w?.person ? (isFree(w.person, start, d.duration) ? "Available" : "Busy") : "";
                        return (
                          <div className="mu-lane" key={r.id} data-all={r.id === "all" ? "" : undefined}>
                            <div><b>{r.name}</b>{word && <small data-free={word === "Available" ? "" : undefined}>{word}</small>}</div>
                            <div role="img" aria-label={r.state === "known" ? `${r.name}: open ${spanWords(r.free)}` : `${r.name}: ${word}`} data-unknown={r.state !== "known" ? "" : undefined}>
                              {r.state === "known" && bar(r.free, r.id === "all" ? "all" : "one")}
                              {start && startMin >= lane.from && startMin < lane.to && <i className="sel" style={{ left: `${pct(startMin)}%`, width: `${(d.duration / (lane.to - lane.from)) * 100}%` }} />}
                            </div>
                          </div>
                        );
                      })}
                      <div className="mu-legend" aria-hidden="true"><span><i data-n="partial" />Shared open hours</span><span><i />Outside open hours</span><span><i data-n="unknown" />Not shared</span></div>
                    </>
                  )}

                  {ready && view !== "times" && (
                    <div className="mu-pick">
                      {view === "people" && (
                        <Dropdown className="fit" label="Inspect start time" value={start ? startMin : 12 * 60} onChange={(v) => choose(at(day, v))} options={Array.from({ length: Math.floor((22 * 60 - d.duration - 8 * 60) / 15) + 1 }, (_, i) => ({ value: 8 * 60 + i * 15, label: timeLabel(8 * 60 + i * 15) }))} />
                      )}
                      <div>
                        {start && end ? <><b>{view === "week" ? `${dayWord(start, now)} · ` : ""}{clock(start)} – {clock(end)}</b><small>{summary(start)}</small></> : <small>Choose a time.</small>}
                      </div>
                      {view === "week" && <button type="button" className="btn sm" onClick={() => setView("people")}>Compare people</button>}
                      <button type="button" className="btn sm primary" disabled={!start || past} onClick={review}>Make a plan</button>
                    </div>
                  )}

                  {ready && view === "times" && !ballot && (
                    <button type="button" className="mu-other" onClick={() => setPicking(true)}>Another time</button>
                  )}
                </div>
              </section>
              <p className="mu-private"><Lock size={14} aria-hidden="true" />Calendar availability is not an RSVP. Private calendar details stay private.</p>
            </>
          )}
        </div>

        <aside className="mu-side" aria-label={panel ? "Review plan" : "Free now"}>
          {panel ?? (
            <>
              <FreeNow start={askStatus} onComposing={setComposing} onPlan={invite} />
              {!composing && <MomentsList limit={3} />}
            </>
          )}
        </aside>
      </div>
      {picking && createPortal(
        // on the body, so nothing on the page can cut it off
        <div className="mu-when">
          <DateTimeField label="Your day and time" hideLabel value={custom} onChange={(v) => { setCustom(v); setSlot(null); }} min={toLocalInput(now)} startOpen onCancel={() => setPicking(false)} onDone={() => { setPicking(false); if (custom) review(); }} />
        </div>,
        document.body,
      )}
    </div>
  );
}

/** The one thing to do with no friends yet. */
function FriendNudge() {
  const { incoming } = useFriends();
  return incoming.length
    ? <button type="button" className="btn primary" onClick={async () => friendActions.tell(await friendActions.accept(incoming[0].id), "Could not accept")}>Accept {first(incoming[0].from.name)}</button>
    : <Link className="btn primary" to="/app/chats?tab=groups" state={{ friends: true }}>Add a friend</Link>;
}
