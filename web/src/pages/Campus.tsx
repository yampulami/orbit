import { useGradClaims } from "../lib/graduation";
import { useAuth } from "../lib/auth";
import { Suspense, lazy, useEffect, useState } from "react";
import ClubGlyph from "../components/ClubGlyph";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { BadgeCheck, CalendarDays, ChevronDown, Compass, Info, MapPin, Plus, ShieldCheck, SlidersHorizontal, UserRound, Users, X } from "lucide-react";
import { isOpen, setDemoRole, useCampusEvents, type Role } from "../lib/campusEvents";
import { CATEGORIES, orgHue, useCampusOrgs, type Org } from "../lib/campusOrgs";
import { dayLabel } from "../lib/look";
import { activityOf } from "../lib/activity";
import { supabase } from "../lib/supabase";
import { notice } from "../lib/notice";
import EventCard from "../components/EventCard";
import EventForm from "../components/EventForm";
import ReviewPanel from "../components/ReviewPanel";
import VerifyStaff from "../components/VerifyStaff";
import ClubApplication from "../components/ClubApplication";
import CohostInvites from "../components/CohostInvites";
import AttendedList from "../components/AttendedList";
import EmptyState from "../components/EmptyState";
import AvatarStack from "../components/AvatarStack";
import { ArrangeItem, ArrangeList } from "../components/Arrange";
import { Search } from "lucide-react";
import { AgendaRow, FeaturedEvent, MonthView, MyAgenda } from "../components/EventViews";
import { eventFlavor } from "../lib/look";
import { applyOrder, useSavedOrder } from "../lib/order";
import { useIsPhone } from "../lib/phone";
import RichText from "../components/RichText";
import VerifiedBadge from "../components/VerifiedBadge";
import Dropdown from "../components/Dropdown";
import CampusSide from "../components/CampusSide";
import EventPopup from "../components/EventPopup";
import { conflictOf, matchesInterests, searchEvents } from "../lib/eventTools";
import { useClasses } from "../lib/classes";
import { loadProfile } from "../lib/profile";

// The map is a big download, so it loads only when its tab is opened.
const CampusMap = lazy(() => import("./CampusMap"));

type Tab = "events" | "mine" | "clubs" | "map";
type View = "discover" | "review";
const TABS: [Tab, string, typeof Compass][] = [["events", "Discover", Compass], ["mine", "My events", CalendarDays], ["clubs", "Clubs", Users], ["map", "Map", MapPin]];
const asTab = (v: string | null): Tab => (v === "clubs" || v === "map" || v === "mine" ? v : "events");

/** Campus: your clubs down a rail on the left, like servers, and Discover beside it: the events and clubs open to everyone on campus. A club is set up first
 *  (a coordinator approves it), and its events are posted from inside the club. Coordinators also get Review on the rail. */
export default function Campus() {
  const nav = useNavigate();
  const { events, pending, reported, isHost, role, canReview: reviewer, hostLabel, ready } = useCampusEvents();
  const { orgs, mine } = useCampusOrgs();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => asTab(params.get("tab")));
  // the tab lives in the address too, so Back from a club returns to the tab you left
  const pickTab = (t: Tab) => { setTab(t); setParams({ tab: t }, { replace: true }); };
  // Links from elsewhere (the old map address, a notification) name the tab to open.
  useEffect(() => { const t = params.get("tab"); if (t === "forsale") nav("/app/marketplace", { replace: true }); else if (t) setTab(asTab(t)); }, [params, nav]);
  const [view, setView] = useState<View>("discover");
  const [menu, setMenu] = useState(false);
  const [clubOrder, setClubOrder] = useSavedOrder("orbit-club-rail");
  const phone = useIsPhone();
  const railClubs = applyOrder(mine.filter((o) => o.status !== "removed"), clubOrder);
  const [creating, setCreating] = useState<"club" | "circle" | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [posting, setPosting] = useState(false);
  const waitingOrgs = orgs.filter((o) => o.status === "pending");
  const myId = useAuth().session?.user.id;
  const { claims } = useGradClaims(reviewer, myId);
  const reviewCount = reviewer ? pending.length + reported.length + waitingOrgs.length + claims.length : 0;
  // a notification or email can open Review directly
  useEffect(() => { if (params.get("view") === "review") setView("review"); }, [params]);
  const current: View = view === "review" && !reviewer ? "discover" : view;
  const go = (v: View) => { setCreating(null); setView(v); };
  // One sentence about what is on.
  const weekEnd = Date.now() + 7 * 24 * 3600_000;
  const thisWeek = events.filter((e) => e.status === "published" && !e.canceled && new Date(e.startsAt).getTime() > Date.now() - 3 * 3600_000 && new Date(e.startsAt).getTime() < weekEnd).length;
  const toJoin = orgs.filter((o) => o.status === "active" && !mine.some((m) => m.id === o.id)).length;
  const head = tab === "mine" ? "Your agenda" : tab === "map" ? "The campus map" : tab === "clubs" ? (toJoin === 0 ? "You have joined every club" : `${toJoin} club${toJoin === 1 ? "" : "s"} and circle${toJoin === 1 ? "" : "s"} to join`) : thisWeek === 0 ? "Nothing on this week" : `${thisWeek} event${thisWeek === 1 ? "" : "s"} this week`;

  return (
    <div className="page campus">
      <div className="campus-shell">
        <nav className="crail" aria-label="Your clubs">
          <button type="button" className="rail-ico rail-home rail-narrow" aria-label="Discover" aria-current={current === "discover" && !creating ? "page" : undefined} data-tip="Discover" onClick={() => go("discover")}><Compass size={22} aria-hidden="true" /></button>
          {TABS.map(([id, label, Icon]) => (
            <button key={id} type="button" className="rail-ico rail-home rail-wide" aria-label={label} aria-current={current === "discover" && !creating && tab === id ? "page" : undefined} onClick={() => { go("discover"); pickTab(id); }}><Icon size={20} aria-hidden="true" /><span className="rail-lbl">{label}</span></button>
          ))}
          {reviewer && (
            <button type="button" className="rail-ico rail-home" aria-label="Review" aria-current={current === "review" && !creating ? "page" : undefined} data-tip="Review" onClick={() => go("review")}>
              <ShieldCheck size={22} aria-hidden="true" /><span className="rail-lbl">Review</span>{reviewCount > 0 && <span className="rail-badge">{reviewCount}</span>}
            </button>
          )}
          <span className="rail-sep" aria-hidden="true" />
          <span className="rail-cap">Your clubs</span>
          <ArrangeList as="div" axis={phone ? "x" : "y"} ids={railClubs.map((o) => o.id)} onChange={setClubOrder} className="rail-clubs">
            {railClubs.map((o) => (
              <ArrangeItem key={o.id} as="div" id={o.id} className="rail-item">
                <Link to={`/app/campus/clubs/${o.id}`} className="rail-ico" style={{ ["--h" as string]: orgHue(o) }} aria-label={o.name} data-tip={o.name} draggable={false}>
                  <span className="rail-glyph"><ClubGlyph icon={o.icon} name={o.name} /></span><span className="rail-lbl">{o.name}</span>
                  {o.status === "pending" && <span className="rail-badge wait" aria-hidden="true" />}
                </Link>
              </ArrangeItem>
            ))}
          </ArrangeList>
          <span className="rail-add">
            <button type="button" className="rail-ico rail-plus" aria-label="Start a club or circle" aria-expanded={menu} data-tip="Start something" onClick={() => setMenu((v) => !v)}><Plus size={22} aria-hidden="true" /><span className="rail-lbl">Start a club</span></button>
            {menu && (
              <span className="rail-menu" role="menu">
                <button type="button" role="menuitem" onClick={() => { setMenu(false); setCreating("club"); }}>{reviewer ? "Set up a club" : "Start a club"}</button>
                <button type="button" role="menuitem" onClick={() => { setMenu(false); setCreating("circle"); }}>Start a circle</button>
              </span>
            )}
          </span>
        </nav>

        <div className="campus-main">
          {creating ? (
            <section className="clubs" aria-label="Start something new">
              <ClubApplication reviewer={reviewer} mode={creating} onCancel={() => setCreating(null)} onSent={(r) => {
                notice.show(creating === "circle"
                  ? { icon: "calendar", title: "Your circle is live", message: "Anyone can join it now. Share it, post to its feed, and give people roles.", ms: 5000 }
                  : r.status === "pending"
                    ? { icon: "calendar", title: "Application sent", message: "The coordinators have it now. You will get a notification when they decide. You can add people to the team while you wait.", ms: 6500 }
                    : { icon: "calendar", title: "Created", message: "You can post events from inside it now.", ms: 4000 });
                setCreating(null);
                if (r.id) nav(`/app/campus/clubs/${r.id}`);
              }} />
            </section>
          ) : current === "review" && reviewer ? (
            <>
              <h1 className="campus-title">Review</h1>
              <ReviewPanel />
            </>
          ) : (
            <>
              <header className="campus-head">
                <h2 className="sr">{head}</h2>
                <div className="ch-top">
                  <p className="ch-date">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
                  {isHost && tab !== "map" && tab !== "clubs" && <button type="button" className="btn sm primary ch-create" onClick={() => { pickTab("events"); setPosting(true); }}><Plus size={15} aria-hidden="true" /> Create event</button>}
                </div>
                <div className="campus-tabs" role="tablist" aria-label="Discover, my events, clubs or map">
                  {TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => pickTab(id)}>{label}</button>)}
                </div>
              </header>
              {(tab === "events" || tab === "mine") && <EventsView mode={tab} events={events} ready={ready} isHost={isHost} role={role} hostLabel={hostLabel} reviewer={reviewer} mine={mine} posting={posting} setPosting={setPosting} />}
              {tab === "clubs" && <ClubsView mine={mine} all={orgs} />}
              {tab === "map" && (
                <>
                  <MapNext events={events} onPlace={(pl) => setParams({ tab: "map", place: pl }, { replace: true })} />
                  <Suspense fallback={<div className="skeleton sk-card" aria-busy="true" />}><CampusMap key={params.get("place") ?? ""} embedded place={params.get("place") ?? undefined} /></Suspense>
                </>
              )}
              {!reviewer && tab !== "map" && (
                <div className="vs-entry">
                  <button type="button" className="link-btn" onClick={() => setVerifying(true)}><BadgeCheck size={14} aria-hidden="true" /> Run student life at your school? Verify your staff role</button>
                </div>
              )}
              {!supabase && tab !== "map" && (
                <div className="cevent-demo">Preview as
                  <Dropdown<Role> className="fit" label="Preview as" value={role ?? "coordinator"} onChange={setDemoRole}
                    options={[{ value: "coordinator", label: "Coordinator (approves clubs and events)" }, { value: "staff", label: "Staff (publishes Official events)" }, { value: "student", label: "Student (a club officer)" }]} />
                </div>
              )}
            </>
          )}
        </div>
      </div>
      {verifying && <VerifyStaff onClose={() => setVerifying(false)} />}
    </div>
  );
}

function Explainer() {
  const [help, setHelp] = useState(false);
  return (
    <div className="explain">
      <button type="button" className="link-btn" aria-expanded={help} onClick={() => setHelp((v) => !v)}><Info size={14} aria-hidden="true" /> Events or hangouts? <ChevronDown size={14} aria-hidden="true" className="chev" /></button>
      {help && (
        <dl className="cevent-explain">
          <div><dt><span className="ebadge official"><BadgeCheck size={12} aria-hidden="true" /> Official campus event</span></dt><dd>Posted by staff, like a department, the library or an instructor. Open to everyone.</dd></div>
          <div><dt><span className="ebadge student"><UserRound size={12} aria-hidden="true" /> Student event</span></dt><dd>Put on by a club a coordinator approved. Open to everyone. Report anything that is wrong.</dd></div>
          <div><dt><span className="ebadge group"><Users size={12} aria-hidden="true" /> Group plan</span></dt><dd>A private plan with friends in a group. Only the group sees it.</dd></div>
        </dl>
      )}
    </div>
  );
}

/** On the map tab: where your next event is, with a button that finds the building. */
function MapNext({ events, onPlace }: { events: ReturnType<typeof useCampusEvents>["events"]; onPlace: (place: string) => void }) {
  const t = Date.now();
  const live = events.filter((e) => e.status === "published" && !e.canceled && e.place && new Date(e.endsAt ?? e.startsAt).getTime() > t);
  const e = live.find((x) => x.mine === "going" || x.mineHost) ?? live[0];
  if (!e) return null;
  return (
    <div className="map-next">
      <span><b>{e.place}</b><small>{e.title} • {new Date(e.startsAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</small></span>
      <button type="button" className="btn dark" onClick={() => onPlace(e.place)}>Directions</button>
    </div>
  );
}

type Ws = { when: "all" | "today" | "week"; src: "all" | "official" | "clubs"; cat: string | null; going: boolean; foryou: boolean };
const NO_FILTERS: Ws = { when: "all", src: "all", cat: null, going: false, foryou: false };

function EventsView({ mode, events, ready, isHost, role, hostLabel, reviewer, mine, posting: form, setPosting: setForm }: { mode: "events" | "mine"; mine: Org[]; events: ReturnType<typeof useCampusEvents>["events"]; ready: boolean; isHost: boolean; role: Role | null; hostLabel: string | null; reviewer: boolean; posting: boolean; setPosting: (v: boolean) => void }) {
  const [all, setAll] = useState(false);
  // a one-line-per-event view, for scanning a busy week; the choice is kept on this device
  const [dense, setDense] = useState(() => { try { return localStorage.getItem("orbit-events-dense") === "1"; } catch { return false; } });
  const toggleDense = () => setDense((d) => { try { localStorage.setItem("orbit-events-dense", d ? "0" : "1"); } catch { /* it still switches */ } return !d; });
  const [f, setF] = useState<Ws>(() => { try { return { ...NO_FILTERS, ...JSON.parse(sessionStorage.getItem("orbit-ev-f2") ?? "{}") }; } catch { return NO_FILTERS; } });
  const [q, setQ] = useState(() => { try { return sessionStorage.getItem("orbit-ev-q") ?? ""; } catch { return ""; } });
  const [shownAs, setShownAs] = useState<"agenda" | "calendar">("agenda");
  const [more, setMore] = useState(false);
  const [openEv, setOpenEv] = useState<{ id: string; manage: boolean; from: DOMRect | null } | null>(() => { const id = new URLSearchParams(window.location.search).get("event"); return id ? { id, manage: false, from: null } : null; });
  const classes = useClasses();
  const uidNow = useAuth().session?.user.id;
  const interests = (uidNow && loadProfile(uidNow)?.interests) || [];
  useEffect(() => { try { sessionStorage.setItem("orbit-ev-f2", JSON.stringify(f)); sessionStorage.setItem("orbit-ev-q", q); } catch { /* it still works */ } }, [f, q]);
  const [day, setDay] = useState<string | null>(null);
  const now = new Date();
  const live = events.filter((e) => isOpen(e, now) && e.status === "published");
  const mineElsewhere = events.filter((e) => e.mineHost && !e.orgId && e.status !== "published" && isOpen(e, now));
  const everything = [...mineElsewhere, ...live].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const dayKey = (iso: string) => new Date(iso).toDateString();
  const inWeek = (iso: string) => new Date(iso).getTime() - now.getTime() < 7 * 24 * 3600_000;
  const cats = [...new Map(everything.map((e) => eventFlavor(e.title, e.description)).filter((x): x is { key: never; label: string } => !!x).map((x) => [x.key as string, x.label])).entries()];
  const keep = (e: (typeof everything)[number]) =>
    (f.when === "all" || (f.when === "today" ? dayKey(e.startsAt) === now.toDateString() : inWeek(e.startsAt)))
    && (f.src === "all" || (f.src === "official" ? e.kind === "official" : e.kind !== "official"))
    && (!f.cat || eventFlavor(e.title, e.description)?.key === f.cat)
    && (!f.going || e.mine === "going" || e.mine === "interested" || e.mineHost)
    && (!f.foryou || matchesInterests(e, interests))
    && (!day || dayKey(e.startsAt) === day);
  const list = everything.filter(keep).filter(searchEvents(q, now) ?? (() => true));
  const extra = (f.src !== "all" ? 1 : 0) + (f.cat ? 1 : 0) + (f.going ? 1 : 0) + (f.foryou ? 1 : 0) + (dense ? 1 : 0);
  const narrowed = !!q.trim() || !!day || f.when !== "all" || extra > (dense ? 1 : 0);
  const featured = !narrowed && shownAs === "agenda" ? list.find((e) => e.status === "published" && !e.canceled) : undefined;
  const rest = list.filter((e) => e !== featured);
  const shown = all ? rest : rest.slice(0, 8);
  const soon = shown.filter((e) => !dense && inWeek(e.startsAt));
  const later = shown.filter((e) => dense || !inWeek(e.startsAt));
  const groups: [string, typeof rest][] = [];
  for (const e of soon) { const k = dayLabel(e.startsAt, now); const g = groups.find((x) => x[0] === k); if (g) g[1].push(e); else groups.push([k, [e]]); }
  const todayN = everything.filter((e) => dayKey(e.startsAt) === now.toDateString()).length;
  const open = (e: { id: string }, manage = false) => setOpenEv({ id: e.id, manage, from: (document.activeElement as HTMLElement | null)?.getBoundingClientRect?.() ?? null });
  const sel = openEv ? everything.find((x) => x.id === openEv.id) ?? events.find((x) => x.id === openEv.id) : undefined;
  const reset = () => { setF(NO_FILTERS); setQ(""); setDay(null); setAll(false); };

  // The heading follows the time of day, like a person would say it.
  const hr = now.getHours(), dow = now.getDay();
  const heading = day ? "That day on campus" : dow === 0 || dow === 6 ? "Your weekend" : hr < 12 ? "What\u2019s happening today" : hr < 17 ? "Coming up on campus" : "Tonight on campus";

  // Posting an event takes over the page, so there is one thing to look at.
  if (form && isHost) return <section className="cevents" aria-label="New event"><EventForm hostLabel={hostLabel} role={role} onDone={() => setForm(false)} /></section>;

  const chip = (label: string, on: boolean, click: () => void) => <button type="button" className="chip-btn" aria-pressed={on} onClick={() => { click(); setAll(false); }}>{label}</button>;
  return (
    <div className="ev-layout">
    <section className="cevents" aria-label={mode === "mine" ? "My events" : "Campus events"}>
      <CohostInvites />
      {mode === "mine" ? (
        <MyAgenda events={events} classes={classes} onOpen={open} />
      ) : (
        <>
      {!ready ? (
        <div aria-busy="true" aria-label="Loading campus events"><div className="skeleton sk-tile" /></div>
      ) : everything.length === 0 ? (
        <p className="rows-empty"><b>No campus events yet.</b> When a department or club posts one, it shows up here and in your bell.</p>
      ) : (
        <>
          {featured && (
            <div className="club-next">
              <div className="ev-sech"><h2>{heading}</h2>{todayN > 0 && <span>{todayN} {todayN === 1 ? "event" : "events"} today</span>}</div>
              <FeaturedEvent e={featured} conflict={conflictOf(featured, everything, classes)} onOpen={open} />
            </div>
          )}
          <div className="ev-sech explore"><h2>{narrowed ? "Events" : "Explore events"}</h2>
            <label className="ev-search"><Search size={15} aria-hidden="true" /><input value={q} maxLength={60} placeholder="Try: music tomorrow" aria-label="Search events" onChange={(x) => { setQ(x.target.value); setAll(false); }} /></label>
          </div>
          <div className="ev-top">
            <div className="chip-row" role="group" aria-label="When">
              {chip("Upcoming", f.when === "all", () => setF({ ...f, when: "all" }))}
              {chip("Today", f.when === "today", () => setF({ ...f, when: "today" }))}
              {chip("This week", f.when === "week", () => setF({ ...f, when: "week" }))}
              {day && <button type="button" className="chip-btn" aria-pressed onClick={() => setDay(null)}>{new Date(day).toLocaleDateString(undefined, { month: "short", day: "numeric" })} <X size={12} aria-hidden="true" /></button>}
            </div>
            <div className="ev-tools">
              <button type="button" className="ev-tool" aria-expanded={more} aria-controls="evf" onClick={() => setMore((v) => !v)}><SlidersHorizontal size={14} aria-hidden="true" /> Filters{extra > 0 && <span className="chip-n">{extra}</span>}</button>
              <span className="ev-bar" aria-hidden="true" />
              <button type="button" className="ev-tool" aria-pressed={shownAs === "calendar"} onClick={() => setShownAs(shownAs === "calendar" ? "agenda" : "calendar")}><CalendarDays size={14} aria-hidden="true" /> {shownAs === "calendar" ? "Agenda" : "Calendar"}</button>
            </div>
          </div>
          {more && (
            <div className="ev-filters" id="evf" role="group" aria-label="More filters">
              <div><span>Source</span><div className="chip-row">
                {chip("All", f.src === "all", () => setF({ ...f, src: "all" }))}
                {chip("Official", f.src === "official", () => setF({ ...f, src: "official" }))}
                {chip("Student clubs", f.src === "clubs", () => setF({ ...f, src: "clubs" }))}
              </div></div>
              {cats.length > 0 && <div><span>Category</span><div className="chip-row">
                {chip("All", !f.cat, () => setF({ ...f, cat: null }))}
                {cats.map(([k, label]) => chip(label, f.cat === k, () => setF({ ...f, cat: f.cat === k ? null : k })))}
              </div></div>}
              <div><span>Show</span><div className="chip-row">
                {chip("Going or saved", f.going, () => setF({ ...f, going: !f.going }))}
                {interests.length > 0 && chip("For you", f.foryou, () => setF({ ...f, foryou: !f.foryou }))}
                {chip("One line each", dense, toggleDense)}
                <label className="ev-date">Date <input type="date" aria-label="Pick a date" value={day ? new Date(day).toLocaleDateString("en-CA") : ""} onChange={(x) => setDay(x.target.value ? new Date(x.target.value + "T00:00").toDateString() : null)} /></label>
              </div></div>
            </div>
          )}
          {shownAs === "calendar" ? <MonthView events={list} onOpen={open} />
          : list.length === 0 ? (
            <p className="rows-empty"><b>Nothing here.</b> <button type="button" className="link-btn" onClick={reset}>Clear filters</button></p>
          ) : (
            <>
              {groups.map(([label, items]) => (
                <div key={label} className="ev-day"><h3>{label}</h3><ul className="ev-list">{items.map((e) => <EventCard key={e.id} e={e} reviewer={reviewer} conflict={conflictOf(e, everything, classes)} onOpen={open} />)}</ul></div>
              ))}
              {later.length > 0 && <div className="ev-day"><h3>{dense ? "All events" : "Later"}</h3><ul className="ev-agendalist">{later.map((e) => <AgendaRow key={e.id} e={e} onOpen={open} />)}</ul></div>}
              {rest.length > 8 && <button type="button" className="link-btn more-link" onClick={() => setAll((v) => !v)}>{all ? "Show fewer" : `Show all ${rest.length}`}</button>}
            </>
          )}
        </>
      )}
      <AttendedList />
      <Explainer />
        </>
      )}
    </section>
    <CampusSide events={everything} mine={mine} day={day} onDay={(k) => { setDay(k); setAll(false); }} />
    {sel && <EventPopup key={sel.id} e={sel} manage={openEv!.manage} from={openEv!.from} conflict={conflictOf(sel, everything, classes)} onClose={() => setOpenEv(null)} />}
    </div>
  );
}

function ClubRow({ o }: { o: Org }) {
  const { events } = useCampusEvents();
  const now = new Date();
  const mine = events.filter((e) => e.orgId === o.id);
  const soon = mine.find((e) => e.status === "published" && !e.canceled && isOpen(e, now));
  const act = activityOf(mine, undefined, now, o.createdAt || undefined);
  const circle = o.kind === "circle";
  const people = o.memberCount + o.members.length;
  return (
    <li>
      <Link className="club-row" style={{ ["--h" as string]: orgHue(o) }} to={`/app/campus/clubs/${o.id}`}>
        <span className="club-mark" aria-hidden="true"><ClubGlyph icon={o.icon} name={o.name} /></span>
        <span className="club-text">
          <strong><RichText text={o.name} />{o.status === "active" && !circle && <VerifiedBadge label={o.kind === "official" ? "Verified: official campus office" : "Verified: approved by a coordinator"} />}</strong>
          <span className="club-sub">{o.description || (o.kind === "official" ? "Official office" : circle ? "Student circle" : "Student club")}</span>
          {soon && <span className="club-soon"><CalendarDays size={12} aria-hidden="true" /> {dayLabel(soon.startsAt, now)}: {soon.title}</span>}
        </span>
        <span className="club-meta">
          {o.status === "active"
            ? <>{(people > 0 || !!soon) && <span className={"act " + act.level} title={act.line || undefined}><i aria-hidden="true" />{act.label}</span>}<span className="club-count"><AvatarStack people={[...o.members, ...o.clubMembers].filter((m, i, l) => l.findIndex((x) => x.id === m.id) === i).map((m) => ({ name: m.name, id: m.id }))} links={false} max={3} size={22} />{people} {people === 1 ? "person" : "people"}</span></>
            : <span className={"ebadge " + (o.status === "paused" ? "no" : "wait")}>{o.status === "pending" ? "Waiting for approval" : o.status === "paused" ? "Paused" : "Not approved"}</span>}
        </span>
      </Link>
    </li>
  );
}

/** Clubs to find. The ones you are in are on the rail, so they are not repeated here. */
function ClubsView({ mine, all }: { mine: Org[]; all: Org[] }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const mineIds = new Set(mine.map((o) => o.id));
  const needle = q.trim().toLowerCase();
  const everyone = all.filter((o) => !mineIds.has(o.id) && o.status === "active");
  const cats = CATEGORIES.filter((c) => everyone.some((o) => o.application.category === c));
  const others = everyone.filter((o) => (!cat || o.application.category === cat) && (!needle || `${o.name} ${o.description} ${o.application.category}`.toLowerCase().includes(needle)));
  const clubs = others.filter((o) => o.kind !== "circle");
  const circles = others.filter((o) => o.kind === "circle");

  return (
    <section className="clubs" aria-label="Clubs">
      {mine.length > 0 && <p className="club-in">You are in {mine.slice(0, 3).map((o, i) => <span key={o.id}>{i > 0 && ", "}<Link to={`/app/campus/clubs/${o.id}`}>{o.name}</Link></span>)}{mine.length > 3 ? ` and ${mine.length - 3} more` : ""}.</p>}
      {everyone.length >= 5 && (
        <div className="club-find">
          <label className="club-search"><Search size={16} aria-hidden="true" /><input value={q} maxLength={40} placeholder="Find a club or circle" aria-label="Find a club or circle" onChange={(e) => setQ(e.target.value)} /></label>
          {cats.length > 1 && (
            <div className="chip-row" role="group" aria-label="Category">
              <button type="button" className="chip-btn" aria-pressed={!cat} onClick={() => setCat("")}>All</button>
              {cats.map((c) => <button key={c} type="button" className="chip-btn" aria-pressed={cat === c} onClick={() => setCat(cat === c ? "" : c)}>{c}</button>)}
            </div>
          )}
        </div>
      )}
      {clubs.length > 0 && (
        <div className="rows-block">
          <h2>Clubs and offices</h2>
          <ul className="club-rows">{clubs.map((o) => <ClubRow key={o.id} o={o} />)}</ul>
        </div>
      )}
      {circles.length > 0 && (
        <div className="rows-block">
          <h2>Student circles</h2>
          <ul className="club-rows">{circles.map((o) => <ClubRow key={o.id} o={o} />)}</ul>
        </div>
      )}
      {others.length === 0 && everyone.length > 0 && <p className="rows-empty">Nothing matches. Try a different word or category.</p>}
      {everyone.length === 0 && (
        <EmptyState title={mine.length ? "You have joined every club here" : "No clubs yet"}>
          {mine.length ? "Use the + on the left to start a new club or circle." : "Use the + on the left to start the first club or circle."}
        </EmptyState>
      )}
    </section>
  );
}

export { EventBadge } from "../components/EventCard";
