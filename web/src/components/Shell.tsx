import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import Avatar from "./Avatar";
import { useDisplayName } from "../lib/displayName";
import { motion } from "framer-motion";
import { Suspense, useEffect, useRef, useState } from "react";
import { Check, Keyboard, LayoutGrid, LogOut, MoreHorizontal, Moon, PanelLeft, SquarePen, Sun } from "lucide-react";
import { CampusIcon, HomeIcon, MarketIcon, MessagesIcon, PlansIcon, SofaIcon } from "./icons";
import { prefetchIdle, prefetchRoute } from "../lib/prefetch";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { enter, slide } from "../lib/motion";
import BadgeToast from "./BadgeToast";
import UndoToast from "./UndoToast";
import NoticeHost from "./NoticeHost";
import { arrival, useArrival } from "../lib/arrival";
import NotificationBell from "./NotificationBell";
import Orb from "./Orb";
import Assistant from "./Assistant";
import { useNotifs } from "../lib/notifs";
import type { OrbMood } from "../lib/orbGaze";
import { isNight } from "../lib/cheer";
import ReminderAlerts from "./ReminderAlerts";
import ClassAlerts from "./ClassAlerts";
import ComposeModal from "./ComposeModal";
import type { Community } from "../shared/feed";
import type { Row } from "../lib/feedData";
import GlobalSearch from "./GlobalSearch";
import CrestBar, { type CrestItem } from "./CrestBar";
import { CampusSolid, HomeSolid, MessagesSolid, PlansSolid } from "./tabIcons";
import { setTheme, useTheme } from "../lib/theme";
import { isVisible, useHang, YOU } from "../lib/hangouts";
import { requestCount, unreadDms, useDms } from "../lib/dms";
import OfflineBanner from "./OfflineBanner";
import Shortcuts from "./Shortcuts";
import PullToRefresh from "./PullToRefresh";
import { useIsPhone } from "../lib/phone";
import { useSwipeTabs } from "../lib/swipeTabs";
import { useKeyboard } from "../lib/keyboard";
import { useCloseMenus } from "../lib/closeMenus";
import { GO } from "../lib/shortcuts";
import { useIsStaff } from "../lib/accountKind";

type SideMode = "hover" | "expanded" | "collapsed";
const SIDE_MODES: { id: SideMode; label: string }[] = [{ id: "expanded", label: "Expanded" }, { id: "collapsed", label: "Collapsed" }, { id: "hover", label: "Expand on hover" }];

/** Four places that matter every day. Free time lives inside Plans ("Find a time") and the map inside Campus, so there is one door for each job. */
const base = [
  { to: "/app/feed", label: "Home", icon: HomeIcon },
  { to: "/app/chats", label: "Chats", icon: MessagesIcon },
  { to: "/app/plans", label: "Plans", icon: PlansIcon },
  { to: "/app/campus", label: "Campus", icon: CampusIcon },
];
/** On the bar for everyone: any group of housemates can share a household, in residence or off campus. */
const roommates = { to: "/app/roommates", label: "Roommates", icon: SofaIcon };
/** Things students sell, give away or look for, on its own page: it is a place people come back to, not part of Campus. */
const market = { to: "/app/marketplace", label: "Marketplace", icon: MarketIcon };
/** The student's own picture is the icon for their profile. */
function YouIcon({ size = 22 }: { size?: number; strokeWidth?: number }) {
  const { session } = useAuth();
  const name = useDisplayName();
  return <Avatar name={name} id={session?.user.id} size={size + 4} className="me-av" />;
}
const you = { to: "/app/profile", label: "You", icon: YouIcon };
const pageName = (path: string) => (path.startsWith("/app/profile") ? "Profile" : [...base, market, roommates].find((i) => path.startsWith(i.to))?.label);

export default function Shell() {
  const loc = useLocation();
  const nav = useNavigate();
  const { session, signOut } = useAuth();
  const dark = useTheme() === "dark";
  const staff = useIsStaff(); // roommates is for students
  const items = staff ? [...base, market] : [...base, market, roommates];
  const railItems = [...items, you];
  useEffect(() => { prefetchIdle(); }, []); // the other pages download quietly once this one is up, so tapping them is instant
  const main = useRef<HTMLElement>(null);
  useEffect(() => { arrival.shellReady(); }, []); // the screen that follows onboarding fades once the app is up
  const { groups, hangouts } = useHang();
  const dmThreads = useDms().threads;
  const unread = unreadDms(dmThreads) + requestCount(dmThreads); // a waiting message request shows on the Chats icon too
  // The logo orb perks up for a few seconds when something new lands in the bell.
  const bellCount = useNotifs().filter((n) => n.unread).length;
  const prevBell = useRef(bellCount);
  // After setup, the logo's ball is not there until Omega has rolled up into its place (see ArrivalScreen); then it pops in.
  const arr = useArrival();
  const logoHold = arr.active ? (arr.landed ? "orb-shown" : "orb-hold") : "";
  const [excited, setLogoMood] = useState<OrbMood>("idle");
  // Late at night the logo orb gets drowsy; tapping it wakes it for a while.
  const [night, setNight] = useState(() => isNight(new Date()));
  const [wakeUntil, setWakeUntil] = useState(0);
  const [, rerender] = useState(0);
  useEffect(() => { const t = window.setInterval(() => setNight(isNight(new Date())), 60_000); return () => window.clearInterval(t); }, []);
  const logoMood: OrbMood = excited === "excited" ? "excited" : night && Date.now() > wakeUntil ? "sleepy" : "idle";
  const wake = () => { setWakeUntil(Date.now() + 90_000); window.setTimeout(() => rerender((n) => n + 1), 90_500); };
  useEffect(() => {
    if (bellCount > prevBell.current) { setLogoMood("excited"); const t = window.setTimeout(() => setLogoMood("idle"), 3500); prevBell.current = bellCount; return () => window.clearTimeout(t); }
    prevBell.current = bellCount;
  }, [bellCount]); // messages you have not opened yet
  // Upcoming hangouts the person has not answered yet. Shown as a small orange dot on Plans.
  const waiting = hangouts.filter((h) => isVisible(h, groups) && !h.rsvps[YOU] && new Date(h.when).getTime() > Date.now()).length;

  // Each page gets its own title, and focus moves to the content so keyboard and screen reader users start there.
  useEffect(() => {
    const here = pageName(loc.pathname);
    document.title = (unread > 0 ? `(${unread > 9 ? "9+" : unread}) ` : "") + (here ? `${here} · Orbit` : "Orbit");
  }, [loc.pathname, unread]);
  useEffect(() => { main.current?.focus({ preventScroll: true }); }, [loc.pathname]);
  const name = useDisplayName();

  // The left bar works like the one in the Supabase dashboard: icons only that open over the page while you point at them, or pinned open
  // (the page makes room), or pinned shut. The choice is remembered on this device.
  // Wide screens start with the names showing, so nobody has to guess what an icon is; narrower ones keep the icons-only bar that opens on hover.
  const [sideMode, setSideMode] = useState<SideMode>(() => { const first: SideMode = window.innerWidth >= 1360 ? "expanded" : "hover"; try { const m = localStorage.getItem("orbit-side-mode"); return m === "expanded" || m === "collapsed" || m === "hover" ? m : first; } catch { return first; } });
  // Settings and the less used things sit under "More", so the bar is the four places, you, and one button.
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => { setMoreOpen(false); }, [loc.pathname]);
  const chooseSide = (m: SideMode) => { setSideMode(m); setSideMenu(false); try { localStorage.setItem("orbit-side-mode", m); } catch { /* ignore */ } };
  const [sideMenu, setSideMenu] = useState(false);
  useEffect(() => {
    if (!sideMenu) return;
    const away = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest?.(".side-mode")) setSideMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setSideMenu(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [sideMenu]);
  const onClub = /\/campus\/clubs\//.test(loc.pathname); // club pages have a channel list of their own, so the bar never pushes them
  const sideClass = sideMode === "expanded" && onClub ? "hover" : sideMode;
  const keyFor = (to: string) => Object.entries(GO).find(([, v]) => v.to === to)?.[0];

  // On phones the same menu is a drawer that slides in from the left, opened by the Orbit circle at the top.
  const [drawer, setDrawer] = useState(false);
  useEffect(() => { setDrawer(false); }, [loc.pathname]);
  useEffect(() => {
    if (!drawer) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [drawer]);

  const [composing, setComposing] = useState(false);
  const [startAt, setStartAt] = useState<Community | undefined>(undefined);
  const [quote, setQuote] = useState<Row | null>(null); // a post the new-post window is quoting
  const newPost = () => { setStartAt(undefined); setQuote(null); setComposing(true); };
  // A page can ask for the new-post window (the feed does on a phone, where the post box is this window), naming who it is for.
  useEffect(() => {
    const open = (e: Event) => { const d = (e as CustomEvent<{ community?: Community; quote?: Row }>).detail; setStartAt(d?.community); setQuote(d?.quote ?? null); setComposing(true); };
    window.addEventListener("orbit-compose", open);
    return () => window.removeEventListener("orbit-compose", open);
  }, []);

  // Phone: the top bar tucks away when you scroll down and comes back when you scroll up, like a phone app.
  const phone = useIsPhone();
  useKeyboard(phone);
  useCloseMenus();
  const [hideTop, setHideTop] = useState(false);
  useEffect(() => {
    if (!phone) { setHideTop(false); return; }
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y > last + 10 && y > 90) setHideTop(true); else if (y < last - 10 || y < 40) setHideTop(false);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [phone]);
  useEffect(() => { setHideTop(false); }, [loc.pathname]);
  const pageTitle = pageName(loc.pathname) ?? "Orbit";
  // Phone: swipe left or right for the next place on the bottom bar. The new page slides in from the side you swiped towards.
  const swiped = useRef<{ to: string; step: 1 | -1 } | null>(null);
  useSwipeTabs(phone, base.map((t) => t.to), loc.pathname, (to, step) => { swiped.current = { to, step }; nav(to); });
  const slideFrom = swiped.current?.to === loc.pathname ? swiped.current.step * 28 : 0;
  // The phone's bottom bar (tablets keep the flat one below): the four places, then More, which is also lit on the pages that live inside it.
  const solid = [HomeSolid, MessagesSolid, PlansSolid, CampusSolid];
  const tabs: CrestItem[] = base.map((t, n) => {
    const Solid = solid[n];
    return {
      label: t.label, to: t.to, outline: <t.icon size={24} />, solid: <Solid />,
      badge: t.to === "/app/chats" && unread > 0 ? <b className="tab-count" role="img" aria-label={`${unread} unread`}>{unread > 9 ? "9+" : unread}</b>
        : t.to === "/app/plans" && waiting > 0 ? <i className="tab-dot" role="img" aria-label={`${waiting} need your answer`} /> : undefined,
    };
  });
  tabs.push({ label: "More", onClick: () => setDrawer(true), expanded: drawer, outline: <LayoutGrid size={24} />, solid: <LayoutGrid size={24} fill="currentColor" /> });
  const here = base.findIndex((t) => loc.pathname.startsWith(t.to));
  const tabAt = drawer || here < 0 ? base.length : here;

  return (
    <div className={"shell side-" + sideClass + (hideTop ? " hide-top" : "")}>
      <a className="skip" href="#main">Skip to content</a>
      <aside className="side" aria-label="Main">
        <div className="side-top">
          <NavLink to="/app/feed" className="logo logo-toggle" aria-label="Orbit, home"><Orb variant="light" size={32} mood={logoMood} onPoke={wake} className={logoHold} /><span className="navtext">Orbit</span></NavLink>
        </div>
        <nav className="navgroup" aria-label="Primary">
          {railItems.map((i) => {
            const k = keyFor(i.to);
            return (
              <NavLink key={i.to} to={i.to} title={k ? `${i.label} · G then ${k.toUpperCase()}` : i.label} aria-label={i.label} onMouseEnter={() => prefetchRoute(i.to)} onFocus={() => prefetchRoute(i.to)} className={({ isActive }) => "navlink" + (isActive ? " active" : "")}>
                {({ isActive }) => (
                  <>
                    {isActive && <motion.span layoutId="side-indicator" className="navpill" transition={slide} />}
                    <i.icon size={22} strokeWidth={1.75} />
                    <span className="navtext">{i.label}</span>
                    {i.to === "/app/chats" && unread > 0 && <span className="nav-dot" role="img" aria-label={`${unread} unread ${unread === 1 ? "message" : "messages"}`} />}
                    {i.to === "/app/plans" && waiting > 0 && <span className="nav-dot" role="img" aria-label={waiting === 1 ? "1 hangout needs your answer" : `${waiting} hangouts need your answer`} />}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
        <button className="compose-btn solo" title="New post · N" aria-label="New post" onClick={newPost}><SquarePen size={22} strokeWidth={1.9} aria-hidden="true" /><span className="navtext">New post</span></button>
        <span className="spacer" />
        <div className="side-more">
        {moreOpen && <div className="side-utils" role="group" aria-label="More">
          <button className="navlink extra" title="Keyboard shortcuts · ?" aria-label="Keyboard shortcuts" onClick={() => window.dispatchEvent(new CustomEvent("orbit-shortcuts"))}>
            <Keyboard size={22} strokeWidth={1.75} />
            <span className="navtext">Shortcuts</span>
          </button>
          <button className="navlink extra" title={dark ? "Switch to light mode" : "Switch to dark mode"} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} aria-pressed={dark} onClick={() => setTheme(dark ? "light" : "dark")}>
            {dark ? <Sun size={22} strokeWidth={1.75} /> : <Moon size={22} strokeWidth={1.75} />}
            <span className="navtext">{dark ? "Light mode" : "Dark mode"}</span>
          </button>
          <button className="navlink extra" title="Sign out" aria-label="Sign out" onClick={async () => { await signOut(); nav("/login", { replace: true }); }}>
            <LogOut size={22} strokeWidth={1.75} />
            <span className="navtext">Sign out</span>
          </button>
          <div className="side-mode">
            <button type="button" className="navlink extra" title="Sidebar control" aria-haspopup="menu" aria-expanded={sideMenu} onClick={() => setSideMenu((v) => !v)}>
              <PanelLeft size={22} strokeWidth={1.75} />
              <span className="navtext">Sidebar</span>
            </button>
            {sideMenu && (
              <div className="side-menu" role="menu" aria-label="Sidebar control">
                <p>Sidebar control</p>
                {SIDE_MODES.map((m) => (
                  <button key={m.id} type="button" role="menuitemradio" aria-checked={sideMode === m.id} onClick={() => chooseSide(m.id)}>
                    <span>{m.label}</span>{sideMode === m.id && <Check size={16} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>}
        <button type="button" className="navlink more-btn" title="More" aria-label="More" aria-haspopup="true" aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)}>
          <MoreHorizontal size={22} strokeWidth={1.75} />
          <span className="navtext">More</span>
        </button>
        </div>
      </aside>
      <div className="content">
        <div className="topline">
          <button type="button" className="logo logo-mobile" aria-label="Open menu" aria-expanded={drawer} onClick={() => setDrawer(true)}><Orb variant="violet" size={34} mood={logoMood} onPoke={wake} className={logoHold} /></button>
          <span className="top-title" aria-hidden="true">{pageTitle}</span>
          <GlobalSearch />
          <NotificationBell />
        </div>
        <motion.main key={loc.pathname} id="main" tabIndex={-1} ref={main} className="main" initial={slideFrom ? { opacity: 0, x: slideFrom } : { opacity: 0, y: 6 }} animate={{ opacity: 1, x: 0, y: 0 }} transition={enter}>
          {/* A page that is still downloading shows its outline instead of an empty screen. */}
          <Suspense fallback={<div className="page" aria-busy="true" aria-label="Loading"><div className="skeleton sk-line" /><div className="skeleton sk-card" /><div className="skeleton sk-card" /></div>}>
            <Outlet />
          </Suspense>
        </motion.main>
      </div>
      <Assistant />
      {phone ? <CrestBar items={tabs} active={tabAt} /> : (
        <nav className="tabbar" aria-label="Main">
          {base.map((t) => (
            <NavLink key={t.to} to={t.to} className={({ isActive }) => "tab" + (isActive ? " active" : "")}>
              <span className="tab-ico"><t.icon size={22} strokeWidth={1.75} />
                {t.to === "/app/chats" && unread > 0 && <b className="tab-count" role="img" aria-label={`${unread} unread`}>{unread > 9 ? "9+" : unread}</b>}
                {t.to === "/app/plans" && waiting > 0 && <i className="tab-dot" role="img" aria-label={`${waiting} need your answer`} />}
              </span>
              <span className="tab-label">{t.label}</span>
            </NavLink>
          ))}
          <button type="button" className={"tab" + (drawer ? " active" : "")} aria-label="More" aria-expanded={drawer} onClick={() => setDrawer(true)}>
            <span className="tab-ico"><LayoutGrid size={22} strokeWidth={1.75} /></span><span className="tab-label">More</span>
          </button>
        </nav>
      )}
      {loc.pathname.startsWith("/app/feed") && <button type="button" className="fab" aria-label="New post" onClick={newPost}><SquarePen size={24} strokeWidth={1.9} aria-hidden="true" /></button>}
      <div className={"drawer-scrim" + (drawer ? " open" : "")} aria-hidden="true" onClick={() => setDrawer(false)} />
      <nav className={"drawer" + (drawer ? " open" : "")} aria-label="Menu" aria-hidden={!drawer} inert={!drawer}>
        <div className="drawer-head"><span className="logo"><Orb variant="violet" size={34} /><span>Orbit</span></span></div>
        {[...base, market, roommates].map((i) => (
          <NavLink key={i.to} to={i.to} className={({ isActive }) => "drawer-link" + (isActive ? " active" : "")}>
            <i.icon size={22} strokeWidth={1.75} /><span>{i.label}</span>
            {i.to === "/app/chats" && unread > 0 && <b className="drawer-count">{unread > 9 ? "9+" : unread}</b>}
          </NavLink>
        ))}
        <NavLink to="/app/profile" className={({ isActive }) => "drawer-link" + (isActive ? " active" : "")}><Avatar name={name} id={session?.user.id} size={26} className="me" /><span>Profile</span></NavLink>
        <button type="button" className="drawer-link" onClick={() => { setDrawer(false); newPost(); }}><SquarePen size={22} strokeWidth={1.75} /><span>New post</span></button>
        <span className="spacer" />
        <button type="button" className="drawer-link" onClick={() => setTheme(dark ? "light" : "dark")}>{dark ? <Sun size={22} strokeWidth={1.75} /> : <Moon size={22} strokeWidth={1.75} />}<span>{dark ? "Light mode" : "Dark mode"}</span></button>
        <button type="button" className="drawer-link" onClick={async () => { await signOut(); nav("/login", { replace: true }); }}><LogOut size={22} strokeWidth={1.75} /><span>Sign out</span></button>
      </nav>
      <OfflineBanner />
      <PullToRefresh />
      <Shortcuts onNew={newPost} />
      <BadgeToast />
      <UndoToast />
      <NoticeHost />
      <ReminderAlerts />
      <ClassAlerts />
      <ComposeModal open={composing} initialCommunity={startAt} initialQuote={quote} onClose={() => setComposing(false)} />
    </div>
  );
}
