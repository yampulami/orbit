import Avatar from "./Avatar";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, SlidersHorizontal, Star } from "lucide-react";
import Dropdown from "./Dropdown";
import { useFriends } from "../lib/friends";
import { hangActions } from "../lib/hangouts";
import { useCampusEvents } from "../lib/campusEvents";
import { loadFriendFree } from "../lib/availability";
import { blocksFromClasses, busySpans, freeStretches, timeLabel, weeklyTimes, type Person } from "../lib/freeTime";
import { pollActions, useTimePolls } from "../lib/timePolls";
import { busyInputNow, useMyBusy } from "../lib/useMyBusy";
import { around, buildMyBusy, busyOn, clashesWith, clockOf, type BusyItem } from "../lib/myBusy";
import DateTimeField from "./DateTimeField";
import { useMapPlaces } from "../lib/mapPlaces";
import { padForTravel } from "../lib/travel";
import { makeGroupAndInvite } from "../lib/groupInvite";
import { DAY_NAMES } from "../lib/classes";
import { haptic } from "../lib/haptics";
import { notice } from "../lib/notice";
import { useIsStaff } from "../lib/accountKind";

/** How many faces show before "All friends". */
const FACES = 7;
const LENGTHS = [{ m: 30, l: "30 min" }, { m: 60, l: "1 hour" }, { m: 90, l: "1.5 hours" }, { m: 120, l: "2 hours" }, { m: 180, l: "3 hours" }];
const WINDOWS = [{ d: 1, l: "Today" }, { d: 3, l: "Next 3 days" }, { d: 7, l: "This week" }, { d: 14, l: "Next 2 weeks" }];
const GRID_FROM = 8 * 60, GRID_TO = 22 * 60;
/** Where a minute of the day sits on a day bar, as a percentage. */
const pct = (min: number) => ((Math.min(Math.max(min, GRID_FROM), GRID_TO) - GRID_FROM) / (GRID_TO - GRID_FROM)) * 100;

/** What the plan is for: it sets a sensible length and title, and the hours that suit it. */
const KINDS = [
  { id: "hangout", label: "Hangout", title: "Hang out", minutes: 90, from: 10 * 60, to: 22 * 60 },
  { id: "study", label: "Study", title: "Study session", minutes: 120, from: 9 * 60, to: 21 * 60 },
  { id: "meal", label: "Meal", title: "Grab food", minutes: 60, from: 11 * 60, to: 20 * 60 },
  { id: "club", label: "Club", title: "Club meeting", minutes: 60, from: 12 * 60, to: 21 * 60 },
  { id: "custom", label: "Other", title: "Plan", minutes: 60, from: 9 * 60, to: 22 * 60 },
] as const;
type KindId = (typeof KINDS)[number]["id"];
const NOT_BEFORE = [{ m: 8 * 60, l: "From any time" }, { m: 9 * 60, l: "From 9 AM" }, { m: 10 * 60, l: "From 10 AM" }, { m: 11 * 60, l: "From 11 AM" }, { m: 12 * 60, l: "From noon" }, { m: 14 * 60, l: "From 2 PM" }, { m: 17 * 60, l: "From 5 PM" }];
const NOT_AFTER = [{ m: 22 * 60, l: "Until late" }, { m: 21 * 60, l: "Until 9 PM" }, { m: 20 * 60, l: "Until 8 PM" }, { m: 18 * 60, l: "Until 6 PM" }, { m: 16 * 60, l: "Until 4 PM" }];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const DAYPARTS = [{ id: "morning", label: "Mornings", from: 8 * 60, to: 12 * 60 }, { id: "afternoon", label: "Afternoons", from: 12 * 60, to: 17 * 60 }, { id: "evening", label: "Evenings", from: 17 * 60, to: 22 * 60 }];
const KIND_WORD: Record<BusyItem["kind"], string> = { class: "class", hangout: "plan", event: "event", meetup: "pod meetup", reminder: "reminder" };
/** "event, interested" or "plan, not answered": what a thing of yours is, and how sure it is. */
const kindWord = (i: BusyItem, staff: boolean) => (i.kind === "class" && staff ? "work" : KIND_WORD[i.kind]) + (i.maybe ? (i.kind === "event" ? ", interested" : ", not answered") : "");

const dayLabel = (d: Date) => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const clock = (d: Date) => timeLabel(d.getHours() * 60 + d.getMinutes());
/** "3p", "2:15p": the time under a face, where there is little room. */
const short = (m: number) => `${Math.floor(m / 60) % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""}${m % 1440 < 720 ? "a" : "p"}`;
const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const listOf = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** "Today", "Tomorrow", "Thu", or "Thu, Dec 17" a week or more out. */
function soon(d: Date, now: Date): string {
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
  return days === 0 ? "Today" : days === 1 ? "Tomorrow" : days < 7 ? d.toLocaleDateString(undefined, { weekday: "short" }) : dayLabel(d);
}

/** Next time that weekday and minute come round (today if it has not passed). */
function nextOccurrence(weekday: number, minute: number, now: Date): Date {
  for (let i = 0; i < 8; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 0, minute);
    if (d.getDay() === weekday && d.getTime() > now.getTime()) return d;
  }
  return new Date(now.getTime() + 86400000);
}

/** One time on offer: a free stretch, or a slot that repeats weekly. */
type Option = { id: string; start: Date; starts: Date[]; day: string; time: string; when: string; available: string[]; missing: string[]; note: string };

/**
 * Find a time, people first: tap the faces and the best time is there, with the others one tap away. The main filters sit in one slim bar, with preferences a button away.
 * Inside a group (`groupId`) a chosen time becomes a hangout in that group; otherwise it makes a private group and messages the friends a link.
 */
export default function ScheduleSync({ groupId, people: given, initialPicked, title = "Find a time" }: { groupId?: string; /** Friends already ticked when it opens. */ initialPicked?: string[]; /** A fixed set of people (a group or a household), instead of picking friends. Only those who share with you count. */ people?: { id: string; name: string }[]; title?: string }) {
  const { friends } = useFriends();
  const nav = useNavigate();
  const { events } = useCampusEvents();
  const [now] = useState(() => new Date());
  const { me: base, input } = useMyBusy(now);
  const { live: places } = useMapPlaces();
  const [whereId, setWhereId] = useState("");
  const [picked, setPicked] = useState<string[]>(initialPicked ?? []);
  const [free, setFree] = useState<{ key: string; sharing: Person[] }>({ key: "", sharing: [] });
  const [allFaces, setAllFaces] = useState(false);
  const [find, setFind] = useState("");
  const [prefs, setPrefs] = useState(false);
  const [duration, setDuration] = useState(60);
  const [days, setDays] = useState(7);
  const [kind, setKind] = useState<KindId>("hangout");
  const [attend, setAttend] = useState<string>("all"); // "all", "half" or a number of people
  const [required, setRequired] = useState<string[]>([]);
  const [notBefore, setNotBefore] = useState(10 * 60); // the Hangout preset
  const [notAfter, setNotAfter] = useState(22 * 60);
  const [skipDays, setSkipDays] = useState<number[]>([]);
  const [buffer, setBuffer] = useState(false);
  const [maybes, setMaybes] = useState(true);
  const [checkAt, setCheckAt] = useState("");
  /** The times being put to a vote, or null when not voting. */
  const [ballot, setBallot] = useState<number[] | null>(null);
  const { available: voting } = useTimePolls();
  const [weekly, setWeekly] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [startAt, setStartAt] = useState<Record<string, number>>({});
  const [confirm, setConfirm] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [error, setError] = useState("");

  // Everyone's free time is asked for once, so each face can say how they are right now and a tap answers at once.
  const everyone = useMemo(() => (given ?? friends).slice(0, 60), [given, friends]);
  const everyoneKey = everyone.map((f) => f.id).join(",");
  useEffect(() => {
    let on = true;
    if (!everyoneKey) return;
    void loadFriendFree(everyone).then((r) => { if (on) setFree({ key: everyoneKey, sharing: r.sharing }); });
    return () => { on = false; };
  }, [everyoneKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const loaded = free.key === everyoneKey;

  const chosen = useMemo(() => given ?? friends.filter((f) => picked.includes(f.id)), [given, friends, picked]);
  const shared: Person[] = useMemo(() => chosen.flatMap((f) => free.sharing.filter((p) => p.id === f.id)), [chosen, free.sharing]);
  const notSharing = loaded ? chosen.filter((f) => !shared.some((p) => p.id === f.id)).map((f) => f.name) : [];
  const chosenKey = chosen.map((f) => f.id).join(",");
  useEffect(() => { setSel(null); setConfirm(null); setBallot(null); setError(""); }, [chosenKey, duration, days, weekly]);

  const spot = places.find((p) => p.id === whereId);
  // Picking where you will meet makes room for the walk from the buildings your classes are in.
  const travel = useMemo(() => (spot ? padForTravel(input.classes, places, spot) : null), [spot, input.classes, places]);
  const me: Person = useMemo(() => {
    const mine = maybes ? base : buildMyBusy(input, now, 15, false);
    return travel ? { ...mine, blocks: blocksFromClasses(travel.classes) } : mine;
  }, [base, travel, maybes, input, now]);
  const staff = useIsStaff();
  const people: Person[] = useMemo(() => [me, ...shared], [me, shared]);
  const crowd = people.length;
  const nameOf = (id: string) => (id === "me" ? "You" : (people.find((p) => p.id === id)?.name ?? "Someone").split(" ")[0]);

  const minAvailable = attend === "all" || crowd < 3 ? crowd : attend === "half" ? Math.max(2, Math.ceil(crowd / 2)) : Math.min(crowd, Math.max(2, Number(attend) || crowd));
  const must = useMemo(() => required.filter((id) => chosen.some((f) => f.id === id)), [required, chosen]);
  const stretches = useMemo(
    () => (weekly ? [] : freeStretches(people, now, { duration, days, buffer: buffer ? 15 : 0, minAvailable, required: must, skipDays, earliest: notBefore, latest: notAfter, max: 6 })),
    [people, now, duration, days, buffer, weekly, minAvailable, must, skipDays, notBefore, notAfter],
  );
  const weeklySlots = useMemo(
    () => (weekly ? weeklyTimes(people, { duration, everyone: minAvailable >= crowd, buffer: buffer ? 15 : 0, earliest: notBefore, latest: notAfter, max: 6 }) : []),
    [people, duration, minAvailable, crowd, buffer, weekly, notBefore, notAfter],
  );
  const kindOf = KINDS.find((k) => k.id === kind)!;
  const pickKind = (id: KindId) => {
    const k = KINDS.find((x) => x.id === id)!;
    setKind(id); setDuration(k.minutes); setNotBefore(Math.max(k.from, 8 * 60)); setNotAfter(k.to);
  };
  const toggleRequired = (id: string) => setRequired((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]));
  const toggleDay = (d: number) => setSkipDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]));
  const limited = notBefore > 8 * 60 || notAfter < 22 * 60 || skipDays.length > 0; // any limit at all, so "drop the limits" has something to drop
  const toggle = (id: string) => { haptic("select"); setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(0, 8))); };

  /** How someone is right now, in a few words. */
  const status = (id: string): { text: string; rank: number } => {
    if (!loaded) return { text: "…", rank: 1 };
    const p = free.sharing.find((x) => x.id === id);
    if (!p) return { text: "not shared", rank: 2 };
    const m = now.getHours() * 60 + now.getMinutes();
    if (m < GRID_FROM || m >= GRID_TO) return { text: "", rank: 1 };
    const spans = busySpans(p, now);
    const busy = spans.find(([s, e]) => m >= s && m < e);
    if (busy) return { text: `busy to ${short(busy[1])}`, rank: 1 };
    const next = spans.find(([s]) => s > m);
    return { text: next ? `free to ${short(next[0])}` : "free now", rank: 0 };
  };
  const faces = [...everyone].sort((a, b) => status(a.id).rank - status(b.id).rank);
  const wanted = find.trim().toLowerCase();
  const shownFaces = given || allFaces
    ? faces.filter((f) => !wanted || f.name.toLowerCase().includes(wanted))
    : faces.filter((f, i) => i < FACES || picked.includes(f.id));

  /** A campus event on at the same time, if there is one worth mentioning. */
  const eventAt = (start: Date, end: Date) => events.find((e) => e.status === "published" && !e.canceled && new Date(e.startsAt) < end && new Date(e.endsAt ?? new Date(new Date(e.startsAt).getTime() + 2 * 3600000)) > start);

  /** What of yours sits either side of a time, and anything unsettled that overlaps it. */
  const yours = (start: Date, end: Date) => {
    const { before, after } = around(input, start, end);
    const might = busyOn(input, start).filter((i) => i.maybe && i.start < end && i.end > start);
    return [
      ...(might.length ? [`You might be at ${might.map((i) => i.label).join(", ")}`] : []),
      ...(before ? [`After ${before.label} (ends ${clockOf(before.end)})`] : []),
      ...(after ? [`Before ${after.label} (${clockOf(after.start)})`] : []),
    ].join(" · ");
  };

  const later = (d: Date) => new Date(d.getTime() + duration * 60000);
  // Best first, as the free-time search ranks them.
  const options: Option[] = weekly
    ? weeklySlots.map((w) => {
        const start = nextOccurrence(w.weekday, w.start, now);
        const clash = clashesWith(input, start, duration)[0];
        return {
          id: `w${w.weekday}-${w.start}`, start, starts: [start], available: w.available, missing: w.missing,
          day: `Every ${DAY_NAMES[w.weekday].slice(0, 3)}`, time: timeLabel(w.start),
          when: `Every ${DAY_NAMES[w.weekday]}, ${timeLabel(w.start)} to ${timeLabel(w.end)}`,
          note: [`First one ${dayLabel(start)}`, ...(clash ? [`you have ${clash.label} then`] : [])].join(", but "),
        };
      })
    : stretches.map((x) => {
        const id = x.from.toISOString();
        const start = x.starts.find((d) => d.getTime() === startAt[id]) ?? x.pick;
        const ev = eventAt(start, later(start));
        return {
          id, start, starts: x.starts, available: x.available, missing: x.missing,
          day: soon(start, now), time: clock(start),
          when: `${soon(start, now)}, ${clock(start)} to ${clock(later(start))}`,
          note: [yours(x.from, x.to), ...(ev ? [`Also on: ${ev.title}`] : [])].filter(Boolean).join(" · "),
        };
      });
  const answer = options.find((o) => o.id === sel) ?? options[0];
  // The other times, a line per day in calendar order.
  const byDay = [...options].sort((a, b) => a.start.getTime() - b.start.getTime())
    .reduce<{ day: string; times: Option[] }[]>((all, o) => { const row = all.find((r) => r.day === o.day); if (row) row.times.push(o); else all.push({ day: o.day, times: [o] }); return all; }, []);

  const canPlan = !!groupId || (!given && chosen.length > 0);
  const canVote = canPlan && voting && !weekly;
  const firstNames = chosen.map((f) => f.name.split(" ")[0]);
  const whatHappens = groupId ? "Plans a hangout in this group." : `Makes a private group, plans it, and messages ${listOf(firstNames)} a link.`;

  async function plan(start: Date) {
    setError("");
    const when = toLocalInput(start);
    // Things change while you read the list, so check once more that you are not already booked then.
    const clash = clashesWith(busyInputNow(), start, duration)[0];
    if (clash) { setError(`You already have "${clash.label}" at that time. Pick another.`); setConfirm(null); return; }
    setMaking(true);
    const hangout = { title: kindOf.title, place: spot?.name ?? "Pick a spot", when, len: duration };
    if (groupId) {
      hangActions.createHangout(groupId, hangout);
      setMaking(false); setConfirm(null);
      haptic("success");
      notice.show({ icon: "calendar", title: "Hangout planned", message: "Everyone in the group can answer it now. Pick a place in the chat.", ms: 4000 });
      return;
    }
    const label = firstNames.slice(0, 3).join(", ");
    const out = await makeGroupAndInvite({ name: label ? `${kindOf.title} with ${label}` : kindOf.title, friends: chosen, hangout });
    setMaking(false); setConfirm(null);
    if (out.error) { setError(out.error); return; }
    haptic("success");
    notice.show({ icon: "calendar", title: "Plan made", message: out.invited.length ? `${out.invited.join(", ")} got an invite link. Pick a place in the group chat.` : "Pick a place in the group chat.", ms: 4500 });
    nav("/app/chats?tab=groups");
  }

  const toggleBallot = (d: Date) => setBallot((b) => (!b ? b : b.includes(d.getTime()) ? b.filter((x) => x !== d.getTime()) : b.length < 3 ? [...b, d.getTime()] : b));

  /** Offer the picked times to the group (making a private group of the chosen friends first when there is none). */
  async function askToVote() {
    if (!ballot) return;
    setError(""); setMaking(true);
    const offered = [...ballot].sort((a, b) => a - b).map((t) => new Date(t));
    const list = offered.map((d) => `${dayLabel(d)} ${clock(d)}`).join(", ");
    let target = groupId;
    if (!target) {
      const out = await makeGroupAndInvite({ name: `${kindOf.title} with ${firstNames.slice(0, 3).join(", ")}`, friends: chosen, about: "and vote on a time" });
      if (out.error) { setMaking(false); setError(out.error); return; }
      target = out.id;
    }
    const problem = await pollActions.ask(target, { title: kindOf.title, place: spot?.name ?? "Pick a spot", minutes: duration, options: offered });
    setMaking(false);
    if (problem) { setError(problem); return; }
    hangActions.send(target, `Vote on a time for ${kindOf.title.toLowerCase()}: ${list}`);
    setBallot(null);
    haptic("success");
    notice.show({ icon: "calendar", title: "Vote sent", message: "Everyone can tick the times they can make. Lock one in from the group chat.", ms: 4500 });
    if (!groupId) nav("/app/chats?tab=groups");
  }

  // "Check a time": one moment you have in mind, and who can make it.
  const checkStart = checkAt ? new Date(checkAt) : null;
  const checkEnd = checkStart ? later(checkStart) : null;
  const checkPast = !!checkStart && checkStart.getTime() < now.getTime();
  const checkMine = checkStart ? busyOn(input, checkStart).filter((i) => i.start < checkEnd! && i.end > checkStart) : [];
  const checkMin = checkStart ? checkStart.getHours() * 60 + checkStart.getMinutes() : 0;
  const busyThen = (p: Person) => busySpans(p, checkStart!).some(([s, e]) => checkMin < e && checkMin + duration > s);
  const checkFree = checkStart ? !clashesWith(input, checkStart, duration).length : false;

  const lengthWord = LENGTHS.find((l) => l.m === duration)?.l ?? `${duration} min`;
  const reset = () => { pickKind(kind); setSkipDays([]); setAttend("all"); setRequired([]); setBuffer(false); setWhereId(""); setMaybes(true); setWeekly(false); };
  const usualHours = notBefore === Math.max(kindOf.from, 8 * 60) && notAfter === kindOf.to;
  const daypart = usualHours ? "any" : DAYPARTS.find((d) => d.from === notBefore && d.to === notAfter)?.id ?? "custom";
  const pickDaypart = (id: string) => {
    const d = DAYPARTS.find((x) => x.id === id);
    setNotBefore(d ? d.from : Math.max(kindOf.from, 8 * 60)); setNotAfter(d ? d.to : kindOf.to);
  };
  const prefCount = [daypart === "custom", skipDays.length > 0, !!whereId, attend !== "all", must.length > 0, buffer, weekly, !maybes].filter(Boolean).length;
  const ready = !!given || chosen.length > 0;

  return (
    <div className="sync fat">
      <h3 className="fat-title">{given ? title : "Who’s coming?"}</h3>

      {everyone.length === 0
        ? <p className="muted fat-hint">{given ? "Nobody else is here yet." : "Add a friend first, then find a time that works for both of you."}</p>
        : (
          <>
            {allFaces && everyone.length > 12 && <input type="search" className="fat-find" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search friends" aria-label="Search friends" />}
            <ul className="fat-faces" aria-label={given ? "Who is counted" : "Pick who is coming"}>
              {shownFaces.map((f) => {
                const on = !!given || picked.includes(f.id);
                const inside = (
                  <>
                    <span className="fat-av"><Avatar name={f.name} id={f.id} size={44} />{!given && on && <i aria-hidden="true"><Check size={11} /></i>}</span>
                    <b>{f.name.split(" ")[0]}</b>
                    <small data-free={status(f.id).rank === 0 ? "" : undefined}>{status(f.id).text || " "}</small>
                  </>
                );
                return <li key={f.id}>{given ? <span className="fat-face">{inside}</span> : <button type="button" className="fat-face" aria-pressed={on} onClick={() => toggle(f.id)}>{inside}</button>}</li>;
              })}
              {!given && everyone.length > FACES && (
                <li><button type="button" className="fat-face" aria-expanded={allFaces} onClick={() => { setAllFaces((v) => !v); setFind(""); }}>
                  <span className="fat-av fat-all">{allFaces ? "–" : `+${everyone.length - shownFaces.length}`}</span><b>{allFaces ? "Fewer" : "All"}</b><small> </small>
                </button></li>
              )}
            </ul>
          </>
        )}

      <div className="fat-bar" role="group" aria-label="Filters">
        <Dropdown className="fit" label="What you are planning" value={kind} onChange={pickKind} options={KINDS.map((k) => ({ value: k.id, label: k.label }))} />
        <Dropdown className="fit" label="How long" value={duration} onChange={setDuration} options={LENGTHS.map((l) => ({ value: l.m, label: l.l }))} />
        {!weekly && <Dropdown className="fit" label="How soon" value={days} onChange={setDays} options={WINDOWS.map((w) => ({ value: w.d, label: w.l }))} />}
        <Dropdown className="fit" label="Time of day" value={daypart} onChange={pickDaypart} options={[{ value: "any", label: "Any time" }, ...DAYPARTS.map((d) => ({ value: d.id, label: d.label })), ...(daypart === "custom" ? [{ value: "custom", label: "My hours" }] : [])]} />
        <button type="button" className="fat-more" aria-expanded={prefs} onClick={() => setPrefs((v) => !v)}>
          <SlidersHorizontal size={15} aria-hidden="true" /> Preferences{prefCount > 0 && <i>{prefCount}</i>}
        </button>
      </div>

      {prefs && (
        <dl className="fat-prefs">
          <dt>Days</dt>
          <dd className="fat-days">{WEEK.map((d) => <button key={d} type="button" aria-pressed={!skipDays.includes(d)} aria-label={DAY_NAMES[d]} onClick={() => toggleDay(d)}>{DAY_NAMES[d].slice(0, 2)}</button>)}</dd>
          <dt>Hours</dt>
          <dd>
            <Dropdown className="fit" label="Not before" value={notBefore} onChange={setNotBefore} options={[...NOT_BEFORE, ...(NOT_BEFORE.some((o) => o.m === notBefore) ? [] : [{ m: notBefore, l: `From ${timeLabel(notBefore)}` }])].sort((x, y) => x.m - y.m).map((o) => ({ value: o.m, label: o.l }))} />
            <Dropdown className="fit" label="Not after" value={notAfter} onChange={setNotAfter} options={[...NOT_AFTER, ...(NOT_AFTER.some((o) => o.m === notAfter) ? [] : [{ m: notAfter, l: `Until ${timeLabel(notAfter)}` }])].sort((x, y) => y.m - x.m).map((o) => ({ value: o.m, label: o.l }))} />
          </dd>
          <dt>Place</dt>
          <dd>
            <Dropdown className="fit" label="Where" value={whereId} onChange={setWhereId} options={[{ value: "", label: "Anywhere" }, ...places.filter((p) => p.category !== "transit").slice(0, 80).map((p) => ({ value: p.id, label: p.name }))]} />
            {spot && <small className="muted">{travel && travel.longest > 0 ? `Leaves up to ${travel.longest} min to walk from class.` : "Close to your classes."}</small>}
          </dd>
          {!given && chosen.length > 1 && <>
            <dt>Must come</dt>
            <dd>{chosen.map((f) => <button key={f.id} type="button" className="fat-opt" aria-pressed={required.includes(f.id)} onClick={() => toggleRequired(f.id)}><Star size={12} aria-hidden="true" />{f.name.split(" ")[0]}</button>)}</dd>
          </>}
          {crowd > 2 && <>
            <dt>Enough</dt>
            <dd><Dropdown className="fit" label="Who has to be free" value={attend} onChange={setAttend}
              options={[{ value: "all", label: "Everyone free" }, { value: "half", label: "Half is enough" }, ...Array.from({ length: Math.max(0, crowd - 2) }, (_, i) => i + 2).map((n) => ({ value: String(n), label: `At least ${n} free` }))]} /></dd>
          </>}
          <dt>Also</dt>
          <dd>
            <button type="button" className="fat-opt" aria-pressed={weekly} onClick={() => setWeekly((v) => !v)}>Every week</button>
            <button type="button" className="fat-opt" aria-pressed={buffer} title="Leave 15 minutes around your other things" onClick={() => setBuffer((v) => !v)}>15 min gaps</button>
            <button type="button" className="fat-opt" aria-pressed={maybes} title="Count invites you have not answered and events you are interested in as busy" onClick={() => setMaybes((v) => !v)}>Maybes are busy</button>
            {(prefCount > 0 || !usualHours) && <button type="button" className="link-btn fat-reset" onClick={reset}>Reset</button>}
          </dd>
        </dl>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      {!ready && everyone.length > 0 && <p className="muted fat-hint">Tap a friend to see when you’re both free.</p>}

      {ready && !loaded && <p className="muted fat-hint" role="status">Checking when they’re free…</p>}

      {ready && loaded && (
        <section className="fat-answer" aria-live="polite">
          {notSharing.length > 0 && <p className="muted sync-note">{listOf(notSharing.map((n) => n.split(" ")[0]))} {notSharing.length === 1 ? "hasn’t" : "haven’t"} shared free time, so these times don’t count them.</p>}

          {!answer && (weekly
            ? <p className="muted">No time repeats every week for everyone. Try a shorter length.</p>
            : (
              <div className="sync-none">
                <p><b>Nothing {lengthWord} long works{crowd > 1 ? " for everyone" : ""}.</b> Try one of these:</p>
                <div className="sync-alts">
                  {duration > 30 && <button type="button" className="btn sm" onClick={() => setDuration(duration > 60 ? 60 : 30)}>Shorten to {duration > 60 ? "1 hr" : "30 min"}</button>}
                  {days < 14 && <button type="button" className="btn sm" onClick={() => setDays(days < 7 ? 7 : 14)}>Look {days < 7 ? "a week" : "two weeks"} ahead</button>}
                  {crowd > 2 && attend === "all" && <button type="button" className="btn sm" onClick={() => setAttend("half")}>Allow some to miss it</button>}
                  {limited && <button type="button" className="btn sm" onClick={() => { setNotBefore(8 * 60); setNotAfter(22 * 60); setSkipDays([]); }}>Drop the time limits</button>}
                  {must.length > 0 && <button type="button" className="btn sm" onClick={() => setRequired([])}>Nobody is a must</button>}
                </div>
              </div>
            ))}

          {answer && !ballot && (
            <div className="fat-pick">
              <div className="fat-pick-when">
                <p className="fat-who">
                  <span className="fat-heads" aria-hidden="true">{chosen.filter((f) => answer.available.includes(f.id)).map((f) => <Avatar key={f.id} name={f.name} id={f.id} size={22} />)}</span>
                  {listOf(answer.available.map(nameOf))}{answer.missing.length > 0 && <> · {listOf(answer.missing.map(nameOf))} can’t</>}
                </p>
                <p className="fat-when">{answer.when}</p>
                {answer.note && <p className="muted fat-note">{answer.note}</p>}
              </div>
              {canPlan && confirm !== answer.id && (
                <div className="fat-act">
                  <button type="button" className="btn primary" onClick={() => setConfirm(answer.id)}>Plan it</button>
                  {answer.starts.length > 1 && <Dropdown className="fit end quiet" label="Start time" value={answer.start.getTime()} onChange={(v) => setStartAt((m) => ({ ...m, [answer.id]: v }))} options={answer.starts.map((d) => ({ value: d.getTime(), label: `Start ${clock(d)}` }))} />}
                </div>
              )}
              {canPlan && confirm === answer.id && (
                <div className="sync-confirm">
                  <p className="muted">{whatHappens}</p>
                  <button type="button" className="btn sm primary" disabled={making} onClick={() => void plan(answer.start)}>{making ? "Making it…" : "Confirm"}</button>
                  <button type="button" className="btn sm" disabled={making} onClick={() => setConfirm(null)}>Cancel</button>
                </div>
              )}
            </div>
          )}

          {answer && ballot && <p className="fat-note"><b>Tap two or three times</b> for them to vote on. {ballot.length} picked.</p>}

          {(options.length > 1 || !!ballot) && (
            <div className="fat-times" role="group" aria-label={ballot ? "Times to vote on" : "All the times"}>
              {byDay.map((row) => (
                <div key={row.day} className="fat-row">
                  <span>{row.day}</span>
                  <div>
                    {row.times.map((o) => {
                      const on = ballot ? ballot.includes(o.start.getTime()) : o.id === answer.id;
                      return <button key={o.id} type="button" className="fat-time" aria-pressed={on} aria-label={`${o.day} ${o.time}`} onClick={() => { if (ballot) toggleBallot(o.start); else { setSel(o.id); setConfirm(null); setError(""); } }}>{o.time}</button>;
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {canVote && !ballot && options.length > 1 && <button type="button" className="link-btn fat-link" onClick={() => { setBallot(options.slice(0, 3).map((o) => o.start.getTime())); setConfirm(null); }}>Let them vote instead</button>}
          {ballot && (
            <div className="sync-go">
              <button type="button" className="btn sm primary" disabled={ballot.length < 2 || making} onClick={() => void askToVote()}>{making ? "Sending…" : "Send the vote"}</button>
              <button type="button" className="link-btn" disabled={making} onClick={() => setBallot(null)}>Cancel</button>
            </div>
          )}

          <details className="sync-adv sync-check">
            <summary>Check a time</summary>
            <DateTimeField label="Time to check" hideLabel value={checkAt} onChange={(v) => { setCheckAt(v); setConfirm(null); setError(""); }} min={toLocalInput(now)} optional placeholder="Pick a day and time" />
            {checkStart && checkEnd && (checkPast
              ? <p className="muted">That time has passed.</p>
              : (
                <div className="sc-out" role="status">
                  <p><b>{dayLabel(checkStart)} · {clock(checkStart)}–{clock(checkEnd)}</b></p>
                  <ul>
                    <li data-busy={checkMine.length ? "" : undefined}>
                      <b>You</b>
                      <span>{checkMine.length ? checkMine.map((i) => `${i.label}, ${clockOf(i.start)}–${clockOf(i.end)} (${kindWord(i, staff)})`).join("; ") : "Free"}</span>
                    </li>
                    {shared.map((p) => <li key={p.id} data-busy={busyThen(p) ? "" : undefined}><b>{p.name.split(" ")[0]}</b><span>{busyThen(p) ? "Busy" : "Free"}</span></li>)}
                    {notSharing.map((n) => <li key={n}><b>{n.split(" ")[0]}</b><span>Not shared</span></li>)}
                  </ul>
                  {canPlan && checkFree && ballot && <div className="sync-go"><button type="button" className="btn sm" aria-pressed={ballot.includes(checkStart.getTime())} onClick={() => toggleBallot(checkStart)}>{ballot.includes(checkStart.getTime()) ? "Remove from vote" : "Add to vote"}</button></div>}
                  {canPlan && checkFree && !ballot && confirm !== "check" && <div className="sync-go"><button type="button" className="btn sm" onClick={() => setConfirm("check")}>Plan this time</button></div>}
                  {canPlan && checkFree && !ballot && confirm === "check" && (
                    <div className="sync-confirm">
                      <p className="muted">{whatHappens}</p>
                      <button type="button" className="btn sm primary" disabled={making} onClick={() => void plan(checkStart)}>{making ? "Making it…" : "Confirm"}</button>
                      <button type="button" className="btn sm" disabled={making} onClick={() => setConfirm(null)}>Cancel</button>
                    </div>
                  )}
                </div>
              ))}
            {checkStart && checkEnd && !checkPast && (
              <div className="sync-grid" aria-label={`The whole of ${dayLabel(checkStart)}`}>
                <div className="sg-axis" aria-hidden="true">{[8, 10, 12, 14, 16, 18, 20, 22].map((h) => <span key={h} style={{ left: `${pct(h * 60)}%` }}>{h === 12 ? "12" : h > 12 ? h - 12 : h}{h >= 12 ? "p" : "a"}</span>)}</div>
                {people.map((p) => (
                  <div key={p.id} className="sg-row">
                    <span className="sg-name">{p.id === "me" ? "You" : p.name.split(" ")[0]}</span>
                    <div className="sg-track" role="img" aria-label={`${p.id === "me" ? "Your" : p.name.split(" ")[0] + "'s"} busy and free hours`}>
                      {busySpans(p, checkStart).map(([s, e], i) => (Math.min(e, GRID_TO) > Math.max(s, GRID_FROM) ? <i key={i} className="sg-busy" style={{ left: `${pct(s)}%`, width: `${pct(e) - pct(s)}%` }} /> : null))}
                      <i className="sg-pick" data-best="" style={{ left: `${pct(checkMin)}%`, width: `${pct(checkMin + duration) - pct(checkMin)}%` }} />
                    </div>
                  </div>
                ))}
                <p className="sg-key"><i className="sg-busy" /> busy <i className="sg-pick" /> the time you picked</p>
                {busyOn(input, checkStart).length === 0
                  ? <p className="muted sg-none">Nothing of yours on this day.</p>
                  : (
                    <ul className="sg-mine" aria-label="Your day">
                      {busyOn(input, checkStart).map((i, n) => (
                        <li key={n} data-maybe={i.maybe ? "" : undefined}><span>{clockOf(i.start)}–{clockOf(i.end)}</span><b>{i.label}</b><small>{kindWord(i, staff)}</small></li>
                      ))}
                    </ul>
                  )}
              </div>
            )}
          </details>
        </section>
      )}
    </div>
  );
}
