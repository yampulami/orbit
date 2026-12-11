import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, ChevronLeft, Search, SlidersHorizontal, Sparkles } from "lucide-react";
import Avatar from "./Avatar";
import Dropdown from "./Dropdown";
import DateTimeField from "./DateTimeField";
import FreeTimePanel from "./FreeTimePanel";
import { MomentsBar } from "./Moments";
import { friendActions, useFriends } from "../lib/friends";
import { forgetAvailability, loadFriendFree } from "../lib/availability";
import { busySpans, timeLabel, type Person } from "../lib/freeTime";
import { dayAt, HEAT_HOURS, isFree, knowledgeOf, match, repeats, timeline, weekCounts, type Candidate, type Participant } from "../lib/planMatch";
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

/** Find a time: pick people, see the windows you share, review, then send. Nothing is sent before the last button. */
export default function FindTime({ preselect }: { preselect?: string[] }) {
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

  const [find, setFind] = useState("");
  const [more, setMore] = useState(false);
  const [slot, setSlot] = useState<{ id: string; start: number } | null>(null);
  const [custom, setCustom] = useState("");
  const [reviewing, setReviewing] = useState(false);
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
  const inputs = [d.picked.join(), d.optional.join(), d.range, d.duration, d.time, d.buffer, d.maybes].join("|");
  const before = useRef(inputs);
  useEffect(() => {
    if (before.current === inputs) return;
    before.current = inputs;
    setSlot(null); setReviewing(false); setBallot(null); setCustom(""); setError(""); setStale("");
  }, [inputs]);

  const picked: Candidate | undefined = results.find((r) => r.id === slot?.id) ?? results[0];
  const start: Date | null = !ready ? null : custom ? new Date(custom) : slot && picked && slot.id === picked.id ? new Date(slot.start) : picked?.start ?? null;
  const end = start ? new Date(start.getTime() + d.duration * 60000) : null;
  const past = !!start && start.getTime() < now.getTime();
  const busyThen = start ? who.filter((w) => w.state === "known" && w.person && !isFree(w.person, start, d.duration)).map((w) => w.name) : [];
  const unknown = who.filter((w) => w.state !== "known");
  const day = start ?? dayAt(now, range.from);
  const lane = { from: time.from, to: time.to };
  const line = timeline(who, day, lane.from, lane.to);
  const heat = ready ? weekCounts(who, now, d.duration) : [];

  const toggle = (id: string) => { haptic("select"); set({ picked: d.picked.includes(id) ? d.picked.filter((x) => x !== id) : [...d.picked, id].slice(0, 8) }); };

  /** A few words on one friend, never guessing that an empty schedule means free. */
  const status = (id: string): string => {
    if (!loaded) return "Checking…";
    const p = shared.people.find((x) => x.id === id);
    const k = knowledgeOf(p);
    if (k === "hidden") return "Not shared";
    if (k === "unknown") return "No schedule yet";
    const m = now.getHours() * 60 + now.getMinutes();
    const spans = busySpans(p!, now);
    const busy = spans.find(([s, e]) => m >= s && m < e);
    if (busy) return `Busy to ${timeLabel(busy[1])}`;
    const next = spans.find(([s]) => s > m);
    return next ? `Open to ${timeLabel(next[0])}` : "Nothing else today";
  };
  const shown = find.trim()
    ? friends.filter((f) => f.name.toLowerCase().includes(find.trim().toLowerCase()))
    : [...chosen, ...friends.filter((f) => !d.picked.includes(f.id))].slice(0, Math.max(6, chosen.length));

  // The typed line becomes a search you can see before it runs.
  const parsed = words.trim().length > 3 ? parsePlan(words, friends) : null;
  const nameOfFriend = (id: string) => friends.find((f) => f.id === id)?.name ?? "Someone";
  const parsedWords = parsed ? [
    parsed.ids.length ? `With ${listOf(parsed.ids.map((i) => first(nameOfFriend(i))))}` : null,
    parsed.when ? RANGES.find((r) => r.id === parsed.when)?.label : null,
    parsed.duration ? lengthWord(parsed.duration) : null,
    parsed.kind ? KINDS.find((k) => k.id === parsed.kind)?.label : null,
  ].filter(Boolean).join(" · ") : "";
  function applyParsed() {
    if (!parsed) return;
    const next: Partial<Draft> = {};
    if (parsed.ids.length) next.picked = parsed.ids.slice(0, 8);
    if (parsed.when) next.range = parsed.when;
    if (parsed.duration) next.duration = LENGTHS.reduce((a, b) => (Math.abs(b - parsed.duration!) < Math.abs(a - parsed.duration!) ? b : a));
    if (parsed.kind) next.kind = parsed.kind;
    set(next);
    setWords("");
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

  if (reviewing && start && end) {
    return (
      <div className="ftw ftw-review">
        <button type="button" className="link-btn ftw-back" onClick={() => { setReviewing(false); setStale(""); setError(""); }}><ChevronLeft size={16} aria-hidden="true" /> Back to times</button>
        <header><h2>Review plan</h2><p className="muted">Nothing has been sent yet.</p></header>
        <label className="ftw-field">Activity<input value={d.title} placeholder={kind.title} maxLength={60} onChange={(e) => set({ title: e.target.value })} /></label>
        <div className="ftw-fact"><span>When</span><b>{dayWord(start, now)}, {clock(start)} to {clock(end)}</b><small>{zone()}</small></div>
        <label className="ftw-field">Where, or an online link<input list="ftw-places" value={d.place} placeholder="Pick a spot later" maxLength={120} onChange={(e) => set({ place: e.target.value })} /></label>
        <datalist id="ftw-places">{places.filter((p) => p.category !== "transit").slice(0, 80).map((p) => <option key={p.id} value={p.name} />)}</datalist>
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
    );
  }

  return (
    <div className="ftw">
      <header className="ftw-head">
        <div><h2>Find a time together</h2><p className="muted">Choose friends, then pick a shared window.</p></div>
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

      {friends.length === 0 ? (
        <div className="ftw-empty">
          <b>Add a friend first</b>
          <p className="muted">Then pick them here and Orbit shows the hours you both have open.</p>
          <FriendNudge />
        </div>
      ) : (
        <div className="ftw-cols">
          <div className="ftw-main">
            <label className="ftw-say">
              <Sparkles size={15} aria-hidden="true" />
              <span className="sr">Describe the plan</span>
              <input value={words} placeholder="Try: an hour to study with a friend this week" onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") applyParsed(); }} />
            </label>
            {parsed && (
              <div className="ftw-parsed" role="status">
                <span>{parsedWords || "Name a friend, a day or a length."}</span>
                {parsed.unclear.map((u) => (
                  <span key={u.word}>Which {u.word}? {u.ids.map((i) => <button key={i} type="button" className="link-btn" onClick={() => { set({ picked: [...new Set([...d.picked, ...parsed.ids, i])] }); setWords(""); }}>{nameOfFriend(i)}</button>)}</span>
                ))}
                {parsedWords && <button type="button" className="btn sm" onClick={applyParsed}>Use this</button>}
              </div>
            )}

            <section aria-labelledby="ftw-who">
              <div className="ftw-sech"><h3 id="ftw-who">Participants</h3><span>{chosen.length} selected</span></div>
              {friends.length > 6 && <label className="ftw-search"><Search size={15} aria-hidden="true" /><input type="search" value={find} placeholder="Search friends" aria-label="Search friends" onChange={(e) => setFind(e.target.value)} /></label>}
              <ul className="ftw-people">
                {shown.map((f) => {
                  const on = d.picked.includes(f.id);
                  return (
                    <li key={f.id}>
                      <button type="button" aria-pressed={on} onClick={() => toggle(f.id)}>
                        <span className="ftw-face"><Avatar name={f.name} id={f.id} size={48} />{on && <i aria-hidden="true"><Check size={12} strokeWidth={3.4} /></i>}</span>
                        <b>{first(f.name)}</b>
                        <small>{status(f.id)}</small>
                      </button>
                    </li>
                  );
                })}
                {shown.length === 0 && <li className="muted">Nobody by that name.</li>}
              </ul>
            </section>

            <div className="ftw-filters" role="group" aria-label="What you are looking for">
              <Dropdown className="fit" label="When" value={d.range} onChange={(v) => set({ range: v })} options={RANGES.map((r) => ({ value: r.id as RangeId, label: r.label }))} />
              <Dropdown className="fit" label="How long" value={d.duration} onChange={(v) => set({ duration: v })} options={LENGTHS.map((m) => ({ value: m, label: lengthWord(m) }))} />
              <Dropdown className="fit" label="Time of day" value={d.time} onChange={(v) => set({ time: v })} options={TIMES.map((t) => ({ value: t.id as TimeId, label: t.label }))} />
              <button type="button" className="ftw-more" aria-expanded={more} onClick={() => setMore((v) => !v)}><SlidersHorizontal size={15} aria-hidden="true" /> More filters</button>
            </div>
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

            {ready && (
              <section aria-labelledby="ftw-av" className="ftw-av">
                <div className="ftw-sech"><h3 id="ftw-av">Availability · {dayWord(day, now)}</h3></div>
                <div className="ftw-lane ftw-all">
                  <b>Everyone known</b>
                  <div role="img" aria-label={`Everyone known is open ${spanWords(line.everyone)}`}>
                    {bar(line.everyone, "all")}
                    {start && startMin >= lane.from && startMin < lane.to && <i className="sel" style={{ left: `${pct(startMin)}%`, width: `${(d.duration / (lane.to - lane.from)) * 100}%` }} />}
                  </div>
                </div>
                <div className="ftw-axis" aria-hidden="true"><span>{timeLabel(lane.from)}</span><span>{timeLabel(lane.to)}</span></div>
                <details>
                  <summary>Compare each person</summary>
                  {line.rows.map((r) => (
                    <div className="ftw-lane" key={r.id}>
                      <b>{r.name}</b>
                      <div role="img" aria-label={r.state === "known" ? `${r.name}: open ${spanWords(r.free)}` : `${r.name}: ${r.state === "hidden" ? "not shared" : "unknown"}`} data-unknown={r.state !== "known" ? "" : undefined}>
                        {r.state === "known" ? bar(r.free, "one") : <em>{r.state === "hidden" ? "Not shared" : "Unknown"}</em>}
                      </div>
                    </div>
                  ))}
                </details>
                <details>
                  <summary>Week overview</summary>
                  <table className="ftw-heat">
                    <caption className="sr">How many of the {who.length} people are known to be free</caption>
                    <thead><tr><td />{heat.map((h) => <th key={h.day.toDateString()} scope="col">{h.day.toLocaleDateString(undefined, { weekday: "short" })}</th>)}</tr></thead>
                    <tbody>{HEAT_HOURS.map((m, i) => <tr key={m}><th scope="row">{timeLabel(m)}</th>{heat.map((h) => <td key={h.day.toDateString()} data-n={Math.ceil((h.counts[i] / who.length) * 3)}>{h.counts[i]}</td>)}</tr>)}</tbody>
                  </table>
                </details>
              </section>
            )}
            {supabase && <div className="nowstrip"><MomentsBar always limit={3} /></div>}
          </div>

          <aside className="ftw-results" aria-label="Suggested times">
            <h3>{ballot ? "Pick 2 to 6 to vote on" : "Suggested times"}</h3>
            <div aria-live="polite" className="ftw-live">
              {chosen.length === 0 && <p className="muted">Pick at least one friend. Their open hours are matched with yours.</p>}
              {chosen.length > 0 && !loaded && <p className="muted">Checking when they’re free…</p>}
              {ready && results.length > 0 && (
                <ul className="ftw-slots">
                  {results.map((c, i) => {
                    const on = ballot ? ballot.includes(c.start.getTime()) : !custom && c.id === picked?.id;
                    const at = !ballot && slot?.id === c.id ? new Date(slot.start) : c.start;
                    const count = `${c.free.length}/${who.length} known free`;
                    return (
                      <li key={c.id}>
                        <button type="button" aria-pressed={on} onClick={() => {
                          if (ballot) setBallot(on ? ballot.filter((t) => t !== c.start.getTime()) : [...ballot, c.start.getTime()].slice(0, 6));
                          else { setSlot({ id: c.id, start: c.start.getTime() }); setCustom(""); setError(""); }
                        }}>
                          <small>{dayWord(c.start, now)}</small>
                          <b>{clock(at)} – {clock(new Date(at.getTime() + d.duration * 60000))}</b>
                          <span data-confirm={c.bucket === "confirm" ? "" : undefined}>{c.bucket === "confirm" ? `Needs confirmation · ${c.unknown.length} unknown` : i === 0 ? `Best match · ${count}` : count}</span>
                          {c.reasons.length > 1 && <em>{c.reasons.slice(1).join(" · ")}</em>}
                        </button>
                        {on && !ballot && c.starts.length > 1 && (
                          <div className="ftw-starts" role="group" aria-label="Other starts in this window">
                            {c.starts.filter((_, k) => k % 2 === 0).slice(0, 8).map((s) => <button key={s.getTime()} type="button" aria-pressed={start?.getTime() === s.getTime()} onClick={() => setSlot({ id: c.id, start: s.getTime() })}>{clock(s)}</button>)}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {ready && results.length === 0 && (
                <div className="ftw-none">
                  <p><b>No shared window in this range.</b></p>
                  {d.range !== "twoweeks" && <button type="button" className="btn sm" onClick={() => set({ range: d.range === "week" ? "twoweeks" : "week" })}>Look further ahead</button>}
                  {d.duration > 30 && <button type="button" className="btn sm" onClick={() => set({ duration: d.duration > 60 ? 60 : 30 })}>Shorten to {d.duration > 60 ? "1 hour" : "30 min"}</button>}
                  {d.time !== "any" && <button type="button" className="btn sm" onClick={() => set({ time: "any" })}>Any time of day</button>}
                  {chosen.filter((f) => !d.optional.includes(f.id)).map((f) => <button key={f.id} type="button" className="btn sm" onClick={() => set({ optional: [...d.optional, f.id] })}>Make {first(f.name)} optional</button>)}
                </div>
              )}
            </div>
            {ready && (
              <>
                {start && !ballot && busyThen.length > 0 && <p className="ftw-warn">{listOf(busyThen)} {are(busyThen)} busy at this time.</p>}
                {start && !ballot && d.range === "twoweeks" && <p className="muted">Weekly at this time works {repeats(who, start, d.duration)} of the next 4 weeks.</p>}
                <details className="ftw-custom">
                  <summary>Another time</summary>
                  <DateTimeField label="Your day and time" hideLabel value={custom} onChange={(v) => { setCustom(v); setSlot(null); }} min={toLocalInput(now)} optional placeholder="Pick a day and time" />
                </details>
                {error && <p className="error" role="alert">{error}</p>}
                {ballot ? (
                  <>
                    <button type="button" className="btn primary" disabled={ballot.length < 2 || sending} onClick={() => void sendVote()}>{sending ? "Sending…" : "Send vote"}</button>
                    <button type="button" className="link-btn" onClick={() => setBallot(null)}>Cancel vote</button>
                  </>
                ) : (
                  <>
                    <button type="button" className="btn primary" disabled={!start || past} onClick={() => { setReviewing(true); setError(""); }}>Review plan</button>
                    <p className="muted">No invitation sent yet.</p>
                    {voting && results.length > 1 && <button type="button" className="link-btn" onClick={() => setBallot(results.slice(0, 3).map((r) => r.start.getTime()))}>Ask them to vote instead</button>}
                  </>
                )}
              </>
            )}
            {ready && unknown.length > 0 && (
              <p className="muted">{listOf(unknown.map((u) => u.name))}: no schedule you can see, so never counted as free.</p>
            )}
          </aside>
        </div>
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
