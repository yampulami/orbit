import { Suspense, lazy, useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import DayStrip from "../components/DayStrip";
import { useIsPhone } from "../lib/phone";
import { CalendarPlus } from "lucide-react";
import PlansPending from "../components/PlansPending";
import DayAgenda from "../components/DayAgenda";
import UpcomingList from "../components/UpcomingList";
// The month calendar and the week board are big: they are only loaded on a larger screen, and a phone gets a day strip and a list instead.
const Calendar = lazy(() => import("../components/Calendar"));
const WeekBoard = lazy(() => import("../components/WeekBoard"));
// "Find a time" is the other half of this page: it loads only when it is opened.
const FindATime = lazy(() => import("./Sync"));
const FreeNow = lazy(() => import("../components/FreeNow"));
import ClassesPanel from "../components/ClassesPanel";
import { useIsStaff } from "../lib/accountKind";
import { feedApi as api, type Row } from "../lib/feedData";

export default function Plans() {
  const phone = useIsPhone();
  const [posts, setPosts] = useState<Row[]>([]);
  const loc = useLocation();
  // Three parts of one page: what is planned, finding a time with friends, and saying you are free now. A link that names friends to plan with opens the second.
  const [params, setParams] = useSearchParams();
  type Tab = "plans" | "free" | "now";
  const tab: Tab = params.get("tab") === "free" || (loc.state as { syncWith?: string[] } | null)?.syncWith ? "free" : params.get("tab") === "now" ? "now" : "plans";
  const goTab = (t: Tab) => setParams(t === "plans" ? {} : { tab: t }, { replace: true, state: undefined });
  const wantsClasses = params.get("classes") === "1";
  const [showClasses, setShowClasses] = useState(wantsClasses);
  const scheduleName = useIsStaff() ? "Work hours" : "Class schedule";
  // Arriving from "Add classes" opens the schedule and brings it into view, once the calendar above it has taken its space.
  useEffect(() => {
    if (!wantsClasses) return;
    setShowClasses(true);
    const timer = window.setTimeout(() => document.querySelector("section.classes")?.scrollIntoView({ block: "start", behavior: "smooth" }), 500);
    return () => window.clearTimeout(timer);
  }, [wantsClasses]);
  const asked = (loc.state as { day?: string } | null)?.day ?? null;
  const [day, setDay] = useState<string>(asked ?? new Date().toDateString());
  useEffect(() => { if (asked) setDay(asked); }, [asked, loc.key]);
  // J and K step through the days, T jumps back to today (not while typing).
  useEffect(() => {
    if (phone || tab !== "plans") return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el?.closest?.("input,textarea,select,[contenteditable=true]")) return;
      const step = e.key === "j" ? 1 : e.key === "k" ? -1 : 0;
      if (step) setDay((d) => new Date(new Date(d).getTime() + step * 864e5).toDateString());
      else if (e.key === "t") setDay(new Date().toDateString());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phone, tab]);
  useEffect(() => { if (!phone) api.list().then(setPosts).catch(() => setPosts([])); }, [phone]);

  const switcher = (
    <div className="plans-top">
      <div className="chats-switch plans-switch" role="tablist" aria-label="Plans">
        <button type="button" role="tab" aria-selected={tab === "plans"} onClick={() => goTab("plans")}>My plans</button>
        <button type="button" role="tab" aria-selected={tab === "free"} onClick={() => goTab("free")}>Find a time</button>
        <button type="button" role="tab" aria-selected={tab === "now"} onClick={() => goTab("now")}>Free now</button>
      </div>
      {tab === "plans" && <button type="button" className="btn primary sm plans-new" onClick={() => goTab("free")}><CalendarPlus size={16} aria-hidden="true" />New plan</button>}
    </div>
  );

  if (tab === "free") {
    return (
      <div className={"page" + (phone ? " plans-phone" : "")}>
        <h1 className="sr">Find a time</h1>
        {switcher}
        <Suspense fallback={<div className="skeleton sk-card" aria-busy="true" />}><FindATime /></Suspense>
      </div>
    );
  }

  if (tab === "now") {
    return (
      <div className={"page" + (phone ? " plans-phone" : "")}>
        <h1 className="sr">Free now</h1>
        {switcher}
        <Suspense fallback={<div className="skeleton sk-card" aria-busy="true" />}><FreeNow /></Suspense>
      </div>
    );
  }

  if (phone) {
    return (
      <div className="page plans-phone plans-page">
        <h1 className="sr">Plans</h1>
        {switcher}
        <PlansPending />
        <DayStrip day={day} onDay={setDay} />
        <DayAgenda day={day} />
        <UpcomingList limit={4} />
        <button type="button" className="btn wide-btn" aria-expanded={showClasses} onClick={() => setShowClasses((v) => !v)}>{showClasses ? `Hide ${scheduleName.toLowerCase()}` : scheduleName}</button>
        {showClasses && <ClassesPanel />}
      </div>
    );
  }

  return (
    <div className="page plans-page">
      <h1 className="sr">Plans</h1>
      {switcher}
      <PlansPending />
      <div className="plans2">
        <div className="plans-col">
          <Suspense fallback={<div className="skeleton sk-card" />}><Calendar posts={posts} day={day} onDay={(k) => setDay(k ?? new Date().toDateString())} details={false} /></Suspense>
          <UpcomingList limit={3} />
          <p className="rail-links">
            <button type="button" className="rm-link" aria-expanded={showClasses} onClick={() => setShowClasses((v) => !v)}>{scheduleName}</button>
          </p>
          {showClasses && <ClassesPanel startOpen />}
        </div>
        <div className="plans-main">
          <DayAgenda day={day} />
          <Suspense fallback={<div className="skeleton sk-card" />}><WeekBoard day={day} onDay={(k) => setDay(k ?? new Date().toDateString())} /></Suspense>
        </div>
      </div>
      <p className="plans-keys">J and K change the day, T goes back to today.</p>
    </div>
  );
}
