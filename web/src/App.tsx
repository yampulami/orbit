import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import ConfirmEmail from "./pages/ConfirmEmail";
import { claimStaffAccess } from "./lib/staffAccess";
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "./lib/auth";
import OrbLoader from "./components/OrbLoader";
import Shell from "./components/Shell";
import Feed from "./pages/Feed";
import { supabase } from "./lib/supabase";
import { feedApi } from "./lib/feedData";
import { ensureProfileRow, loadProfile, pullProfile, saveProfile } from "./lib/profile";
import { nameFor } from "./lib/displayName";
import ArrivalScreen from "./components/ArrivalScreen";
import { profileChanged } from "./lib/nudges";
import { bindHang, hangActions, hangLive, unbindHang } from "./lib/hangouts";
import { notice } from "./lib/notice";
import { bindReminders, unbindReminders } from "./lib/reminders";
import { bindPins, unbindPins } from "./lib/pins";
import { bindPlaces, unbindPlaces } from "./lib/placeVotes";
import { bindRoommates, unbindRoommates } from "./lib/roommates";
import { bindDms, unbindDms } from "./lib/dms";
import { bindFriends, unbindFriends } from "./lib/friends";
import { bindNotifs, unbindNotifs } from "./lib/notifs";
import { bindClasses, unbindClasses, useClasses } from "./lib/classes";
import { bindSharing, pushBusy, unbindSharing, useSharing } from "./lib/availability";
import { useBusyInput } from "./lib/useMyBusy";
import { datedBusy } from "./lib/myBusy";
import { bindMyMeetups, unbindMyMeetups } from "./lib/clubPods";
import { bindTimePolls, unbindTimePolls } from "./lib/timePolls";
import { bindMomentPrefs, unbindMomentPrefs } from "./lib/momentPrefs";
import { bindCampusEvents, unbindCampusEvents } from "./lib/campusEvents";
import { bindCampusOrgs, unbindCampusOrgs } from "./lib/campusOrgs";
import { clearVerified } from "./lib/verified";
import { bindCheckins, unbindCheckins } from "./lib/checkin";
import ErrorBoundary from "./components/ErrorBoundary";
import CheerHost from "./components/CheerHost";
import { bindBlocks, unbindBlocks } from "./lib/safety";
import { loadKind } from "./lib/accountKind";

// Everything except the main feed loads when it is first opened, so the first download stays small.
const Landing = lazy(() => import("./pages/Landing"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const Legal = lazy(() => import("./pages/Legal"));
const EmailOff = lazy(() => import("./pages/EmailOff"));
const Plans = lazy(() => import("./pages/Plans"));
const Chats = lazy(() => import("./pages/Chats"));
const Profile = lazy(() => import("./pages/Profile"));
const Person = lazy(() => import("./pages/Person"));
const Roommates = lazy(() => import("./pages/Roommates"));
const MarketplacePage = lazy(() => import("./pages/MarketplacePage"));
const Campus = lazy(() => import("./pages/Campus"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Club = lazy(() => import("./pages/Club"));
const CheckIn = lazy(() => import("./pages/CheckIn"));
const Onboarding = lazy(() => import("./pages/Onboarding"));

function Protected({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  if (loading) return <div className="ol-page"><OrbLoader label="Connecting" state="connecting" look="stack" /></div>;
  return session ? <>{children}</> : <Navigate to="/login" replace />;
}

/** Has this person chosen their university yet? That is what finishing onboarding means, because everything in the app is limited to it. */
function useOnboarded(userId: string | undefined, fallbackName = "Student") {
  const [state, setState] = useState<"checking" | "yes" | "no">("checking");
  const [campusKey, setCampusKey] = useState<string | undefined>();
  const nameRef = useRef(fallbackName);
  nameRef.current = fallbackName;
  useEffect(() => {
    let alive = true;
    setState("checking");
    feedApi.campus()
      .then(async (c) => {
        // On a new device the answers are not here yet: bring them down from the account before the app opens.
        if (c && userId && supabase && !loadProfile(userId)) {
          const p = await pullProfile(userId).catch(() => null);
          if (p) { saveProfile(userId, p); profileChanged(); }
        }
        // Accounts from before profiles were kept in the database have no row, so classmates would see them as "Student". Make it.
        if (c && userId && supabase) await ensureProfileRow(userId, nameRef.current).catch(() => undefined);
        if (alive) { setCampusKey(c?.key); setState(c ? "yes" : "no"); }
      })
      .catch(() => { if (alive) setState("yes"); });
    return () => { alive = false; };
  }, [userId]);
  return { state, campusKey };
}

/** The app itself: signed in, and onboarded. Anyone who has not picked a university goes to onboarding first. */
function InApp({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const nav = useNavigate();
  const classesFor = session?.user.id;
  // The class schedule is kept on this device for this person, in demo mode and with a database alike.
  useEffect(() => { if (!classesFor) return; bindClasses(classesFor); return () => unbindClasses(); }, [classesFor]);
  // Free time (busy blocks, no class names) is shared with friends only if the student turned that on, and stays in step with their classes.
  const myClasses = useClasses();
  const sharing = useSharing();
  useEffect(() => { if (!classesFor) return; bindSharing(classesFor); return () => unbindSharing(); }, [classesFor]);
  useEffect(() => { if (!classesFor) return; bindMomentPrefs(classesFor); return () => unbindMomentPrefs(); }, [classesFor]);
  // Friends see when you are busy, so send it again whenever the hours change (not on every refresh of the data behind them).
  const busyInput = useBusyInput();
  const busyDates = datedBusy(busyInput, new Date());
  const busyKey = busyDates.map((i) => `${i.start.getTime()}-${i.end.getTime()}`).join(",");
  useEffect(() => { if (!sharing.on) return; const t = window.setTimeout(() => void pushBusy(myClasses, busyDates), 800); return () => window.clearTimeout(t); }, [sharing.on, myClasses, busyKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const { state: done, campusKey } = useOnboarded(session?.user.id, nameFor(session));
  const uid = session?.user.id;
  // With a database, groups and hangouts load for this student once their campus is known, and are forgotten when they leave.
  useEffect(() => {
    if (!hangLive || done !== "yes" || !uid || !campusKey) return;
    const meta = session?.user.user_metadata as { name?: string } | undefined;
    const name = loadProfile(uid)?.name || meta?.name || session?.user.email?.split("@")[0] || "Student";
    bindHang({ id: uid, name, campusKey });
    bindReminders(uid);
    bindPins(uid);
    bindPlaces(uid);
    bindRoommates(uid);
    bindDms(uid);
    bindFriends(uid);
    bindNotifs(uid);
    bindBlocks(uid);
    bindCampusEvents(uid);
    bindMyMeetups(uid);
    bindTimePolls(uid);
    // If the school's staff directory lists this person, they get their role now; the campus events then load again with it.
    let alive = true;
    void claimStaffAccess().then((role) => { if (alive && role) { unbindCampusEvents(); bindCampusEvents(uid); void loadKind(uid, true); } });
    bindCampusOrgs(uid);
    bindCheckins(uid);
    // An invite link opened before signing in leaves its code here. Use it now that the person is in.
    let waiting: string | null = null;
    try { waiting = sessionStorage.getItem("orbit-join-code"); if (waiting) sessionStorage.removeItem("orbit-join-code"); } catch { /* ignore */ }
    if (waiting) {
      hangActions.joinWithCode(waiting).then((problem) => {
        if (problem) notice.show({ icon: "alert", title: "That invite did not work", message: problem });
        else { notice.show({ icon: "pin", title: "You joined the group", message: "It is on your Groups list.", ms: 4000 }); nav("/app/chats?tab=groups"); }
      });
    }
    return () => { alive = false; unbindHang(); unbindReminders(); unbindPins(); unbindPlaces(); unbindRoommates(); unbindDms(); unbindFriends(); unbindNotifs(); unbindBlocks(); unbindCampusEvents(); unbindCampusOrgs(); unbindCheckins(); unbindMyMeetups(); unbindTimePolls(); clearVerified(); };
  }, [done, uid, campusKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (done === "checking") return <div className="ol-page"><OrbLoader label="Finding your campus" state="searching" look="stack" /></div>;
  return done === "yes" ? <>{children}</> : <Navigate to="/onboarding" replace />;
}

/** Onboarding is only for people who have not finished it. */
function OnboardingGate() {
  const { session, loading } = useAuth();
  if (loading) return <div className="ol-page"><OrbLoader label="Connecting" state="connecting" look="stack" /></div>;
  // No account yet: setup comes first, and making the account is its second to last page. With one, finished people go straight to the app.
  return session ? <OnboardedCheck userId={session.user.id} /> : <Onboarding />;
}
function OnboardedCheck({ userId }: { userId: string }) {
  const { state: done } = useOnboarded(userId);
  if (done === "checking") return <div className="ol-page"><OrbLoader label="Setting things up" state="weaving" look="stack" /></div>;
  return done === "yes" ? <Navigate to="/app" replace /> : <Onboarding />;
}

/** An invite link, /join/CODE. It remembers the code and sends the person on; they join once they are signed in and set up. */
function JoinLink() {
  const { code } = useParams();
  try { if (code) sessionStorage.setItem("orbit-join-code", code.toUpperCase()); } catch { /* ignore */ }
  return <Navigate to="/app/chats?tab=groups" replace />;
}

/** The old addresses still work: they go to the new place and keep whatever the link carried (a chat to open, a place to plan at). */
function Moved({ to }: { to: string }) {
  return <Navigate to={to} replace state={useLocation().state} />;
}

export default function App() {
  return (
    <ErrorBoundary>
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/signup" element={<Navigate to="/onboarding" replace />} />
        <Route path="/forgot" element={<ForgotPassword />} />
        <Route path="/auth/confirm" element={<ConfirmEmail />} />
        <Route path="/terms" element={<Legal kind="terms" />} />
        <Route path="/privacy" element={<Legal kind="privacy" />} />
        <Route path="/email-off" element={<EmailOff />} />
        <Route path="/join/:code" element={<JoinLink />} />
        <Route path="/onboarding" element={<OnboardingGate />} />
        <Route path="/app" element={<Protected><InApp><Shell /></InApp></Protected>}>
          <Route index element={<Navigate to="feed" replace />} />
          <Route path="feed" element={<Feed />} />
          <Route path="chats" element={<Chats />} />
          <Route path="messages" element={<Moved to="/app/chats" />} />
          <Route path="groups" element={<Moved to="/app/chats?tab=groups" />} />
          <Route path="sync" element={<Moved to="/app/plans?tab=free" />} />
          <Route path="roommates" element={<Roommates />} />
          <Route path="marketplace" element={<MarketplacePage />} />
          <Route path="plans" element={<Plans />} />
          <Route path="campus" element={<Campus />} />
          <Route path="campus/clubs/:id" element={<Club />} />
          <Route path="checkin/:id" element={<CheckIn />} />
          <Route path="map" element={<Moved to="/app/campus?tab=map" />} />
          <Route path="alumni" element={<Moved to="/app/feed" />} />
          <Route path="profile" element={<Profile />} />
          <Route path="people/:id" element={<Person />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
      <ArrivalScreen />
      <CheerHost />
    </Suspense>
    </ErrorBoundary>
  );
}
