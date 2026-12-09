import { Suspense, lazy, useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import DayStrip from "../components/DayStrip";
import PlansPending from "../components/PlansPending";
import ComingUp from "../components/ComingUp";
import DayAgenda from "../components/DayAgenda";
// The month calendar is big, and only needed when someone asks for it.
const Calendar = lazy(() => import("../components/Calendar"));
// "Find a time" is the other half of this page: it loads only when it is opened.
const FindATime = lazy(() => import("./Sync"));
import ClassesPanel from "../components/ClassesPanel";
import { useIsStaff } from "../lib/accountKind";
import { feedApi as api, type Row } from "../lib/feedData";

/** Plans is one list: what needs your answer, then what is coming up. Picking a date shows that day instead. */
export default function Plans() {
  const [posts, setPosts] = useState<Row[]>([]);
  const loc = useLocation();
  // Two halves of one page: what is planned, and finding a time with friends. A link that names friends to plan with opens the second.
  const [params, setParams] = useSearchParams();
  const tab: "plans" | "free" = params.get("tab") === "free" || (loc.state as { syncWith?: string[] } | null)?.syncWith ? "free" : "plans";
  const goTab = (t: "plans" | "free") => setParams(t === "free" ? { tab: "free" } : {}, { replace: true, state: undefined });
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
  const [day, setDay] = useState<string | null>(asked);
  useEffect(() => { if (asked) setDay(asked); }, [asked, loc.key]);
  const [month, setMonth] = useState(false);
  useEffect(() => { if (month) api.list().then(setPosts).catch(() => setPosts([])); }, [month]);

  const switcher = (
    <div className="chats-switch plans-switch" role="tablist" aria-label="Plans">
      <button type="button" role="tab" aria-selected={tab === "plans"} onClick={() => goTab("plans")}>Plans</button>
      <button type="button" role="tab" aria-selected={tab === "free"} onClick={() => goTab("free")}>Find a time</button>
    </div>
  );

  if (tab === "free") {
    return (
      <div className="page">
        <h1 className="sr">Find a time</h1>
        {switcher}
        <Suspense fallback={<div className="skeleton sk-card" aria-busy="true" />}><FindATime /></Suspense>
      </div>
    );
  }

  return (
    <div className="page plans-one">
      <h1 className="sr">Plans</h1>
      {switcher}
      <DayStrip day={day ?? ""} onDay={(k) => setDay((d) => (d === k ? null : k))} />
      <p className="rail-links">
        <button type="button" className="rm-link" aria-expanded={month} onClick={() => setMonth((v) => !v)}>{month ? "Hide month" : "Month"}</button>
        {" · "}<button type="button" className="rm-link" aria-expanded={showClasses} onClick={() => setShowClasses((v) => !v)}>{scheduleName}</button>
      </p>
      {month && <Suspense fallback={<div className="skeleton sk-card" />}><Calendar posts={posts} day={day ?? new Date().toDateString()} onDay={setDay} details={false} /></Suspense>}
      {showClasses && <ClassesPanel startOpen />}
      {day ? (
        <>
          <p className="rail-links"><button type="button" className="rm-link" onClick={() => setDay(null)}>Back to everything coming up</button></p>
          <DayAgenda day={day} />
        </>
      ) : (
        <>
          <PlansPending />
          <ComingUp />
        </>
      )}
    </div>
  );
}
