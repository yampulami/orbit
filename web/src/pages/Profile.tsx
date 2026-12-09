import { useEffect, useState, type FormEvent } from "react";
import Avatar from "../components/Avatar";
import AvatarPicker from "../components/AvatarPicker";
import { Link, useSearchParams } from "react-router-dom";
import GradientMenu from "../components/GradientMenu";
import ProfileActivity, { profileTabs, useProfileRows, type ProfileTab } from "../components/ProfileActivity";
import RichText from "../components/RichText";
import { gradientFor } from "../lib/look";
import { loadAbout, type About } from "../lib/about";
import { ArrowLeft, Bell, Flame, GraduationCap, HelpCircle, Lock, LogOut, Pencil, Settings as SettingsIcon, SlidersHorizontal, Trash2, User } from "lucide-react";
import { NAME_MAX, renameMe, useDisplayName } from "../lib/displayName";
import { pushSupported } from "../lib/push";
import { haptic, setHaptics, useHaptics } from "../lib/haptics";
import { setShowActive, useShowActive } from "../lib/active";
import { install, useInstall } from "../lib/install";
import AboutEditor from "../components/AboutEditor";
import AlumniDetails from "../components/AlumniDetails";
import { disableDeviceAlerts, enableDeviceAlerts, notifyDevice, useDeviceAlerts } from "../lib/deviceAlerts";
import { setNudge, useNudges } from "../lib/nudges";
import { notice } from "../lib/notice";
import { AccountCard } from "../components/AccountCard";
import PersonalEmail from "../components/PersonalEmail";
import { GraduationPanel } from "../components/Graduation";
import KindSetting from "../components/KindSetting";
import { useIsStaff } from "../lib/accountKind";
import AlumBadge from "../components/AlumBadge";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import BadgeIcon from "../components/BadgeIcon";
import { ThemeSegment } from "../components/ThemeControls";
import { useAuth } from "../lib/auth";
import { isGuestEmail } from "../lib/demoAuth";
import { safetyActions, safetyLive, useBlocks } from "../lib/safety";
import { checkUsername, normalizeUsername, saveUsername, suggestUsername, USERNAME_MAX } from "../lib/username";
import { badges, earnedIds, progress, streakWeeks, useProgress, type Area } from "../lib/progress";

const AREAS: Area[] = ["Feed", "Groups", "Hangouts", "Everywhere"];

export default function Profile() {
  const { session, signOut, deleteAccount, refresh } = useAuth();
  const isGuest = !!(session?.user as { is_anonymous?: boolean } | undefined)?.is_anonymous || isGuestEmail(session?.user.email);
  const [deleting, setDeleting] = useState<"idle" | "asking" | "working">("idle");
  const [deleteError, setDeleteError] = useState("");
  const blocked = useBlocks();

  // Your username: how friends find you, add you to groups, and how you can sign in. Unique across Orbit.
  const [username, setUsernameValue] = useState<string | null | undefined>(undefined); // undefined while loading
  const [editingUser, setEditingUser] = useState(false);
  const [userDraft, setUserDraft] = useState("");
  const [userError, setUserError] = useState("");
  const [savingUser, setSavingUser] = useState(false);
  useEffect(() => {
    if (!supabase || !session) return;
    let alive = true;
    Promise.resolve(supabase.from("student_profiles").select("username").eq("user_id", session.user.id).maybeSingle()).then(({ data }) => { if (alive) setUsernameValue((data as { username: string | null } | null)?.username ?? null); }, () => { if (alive) setUsernameValue(null); });
    return () => { alive = false; };
  }, [session]);

  // Until onboarding is finished the name chosen at sign up lives only in the account's sign-up data, so show that rather than nothing.
  const signupName = session?.user.user_metadata?.username;
  const shownUsername = username || (typeof signupName === "string" && signupName ? normalizeUsername(signupName) : null);

  async function submitUsername(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setSavingUser(true);
    const problem = await saveUsername(session.user.id, userDraft);
    setSavingUser(false);
    if (problem) { setUserError(problem); return; }
    setUsernameValue(normalizeUsername(userDraft));
    setEditingUser(false); setUserError("");
    notice.show({ icon: "pin", title: "Username saved", message: `Friends can find you as @${normalizeUsername(userDraft)}.`, ms: 3500 });
  }
  const email = session?.user.email;
  const name = useDisplayName();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [nameError, setNameError] = useState("");
  const [saving, setSaving] = useState(false);

  async function saveName(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const problem = await renameMe(session, draft);
    setSaving(false);
    if (problem) { setNameError(problem); return; }
    refresh();
    setEditing(false); setNameError("");
    notice.show({ icon: "pin", title: "Name updated", message: "This is how you show up to everyone now.", ms: 3500 });
  }
  const nav = useNavigate();
  const p = useProgress();
  const earned = earnedIds(p);
  const weeks = streakWeeks(p);
  const nudges = useNudges(session?.user.id);
  const device = useDeviceAlerts();
  const feel = useHaptics();
  const showingActive = useShowActive();
  const installable = useInstall();
  const uid = session?.user.id;
  const staff = useIsStaff();
  const [params, setParams] = useSearchParams();
  const [sub, setSub] = useState<"account" | "privacy" | "prefs" | "notifs" | "campus" | "help">("account");
  const TABS: ProfileTab[] = ["posts", "reposts", "clubs", "edit", "settings"];
  const asked = params.get("tab");
  const tab: ProfileTab = TABS.includes(asked as ProfileTab) ? (asked as ProfileTab) : "posts";
  const setTab = (t: ProfileTab) => setParams(t === "posts" ? {} : { tab: t }, { replace: true });
  // 1 to 5 switch sections (not while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest?.("input,textarea,select,[contenteditable=true]")) return;
      const n = Number(e.key);
      if (n >= 1 && n <= TABS.length) setParams(TABS[n - 1] === "posts" ? {} : { tab: TABS[n - 1] }, { replace: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const data = useProfileRows(uid ?? "");
  const [about, setAbout] = useState<About | null>(null);
  useEffect(() => { if (!uid) return; let alive = true; loadAbout(uid).then((a) => { if (alive) setAbout(a); }, () => undefined); return () => { alive = false; }; }, [uid, tab]);

  async function toggleDevice() {
    if (device.on) { disableDeviceAlerts(); return; }
    const r = await enableDeviceAlerts();
    if (r === "denied") notice.show({ icon: "alert", title: "Alerts are blocked", message: "Your browser is blocking notifications from Orbit. Allow them in the site settings next to the address bar, then try again." });
    else if (r === "unsupported") notice.show({ icon: "alert", title: "Not available here", message: "This browser can't show device alerts. The bell in the top bar still shows everything that needs you." });
  }

  async function testAlert() {
    const shown = await notifyDevice("Orbit test alert", "If you can see this, device alerts work.", "orbit-test");
    notice.show(shown
      ? { icon: "pin", title: "Test alert sent", message: "Look in the corner of your screen or your notifications. If nothing appeared, check that notifications are allowed for your browser in your device's settings (on Windows: Settings, System, Notifications) and that Do not disturb or Focus is off.", ms: 12000 }
      : { icon: "alert", title: "The test alert did not show", message: "Turn on \"Alert me on this device\" first, and allow notifications for Orbit in your browser." });
  }

  const sections = [["account", "Account", User], ["privacy", "Privacy & security", Lock], ["prefs", "Preferences", SlidersHorizontal], ["notifs", "Notifications", Bell], ["campus", "Campus", GraduationCap], ["help", "Help & support", HelpCircle]] as const;

  return (
    <div className="page">
      <h1 className="sr">{tab === "settings" ? "Settings" : "Profile"}</h1>
      {tab !== "settings" && <>
      <header className="pf-head">
        <Avatar name={name} id={uid} size={88} className="pf-av" />
        <div className="pf-info">
          <div className="pf-line">
            <h2>{name}<AlumBadge id={uid} /></h2>
            <span className="pf-actions">
              <button type="button" className="btn sm" onClick={() => setTab(tab === "edit" ? "posts" : "edit")}><Pencil size={14} aria-hidden="true" />{tab === "edit" ? "Done" : "Edit profile"}</button>
              <button type="button" className="ac-icon" aria-label="Settings" onClick={() => setTab("settings")}><SettingsIcon size={18} aria-hidden="true" /></button>
            </span>
          </div>
          {shownUsername
            ? <p className="pf-handle" aria-label={`Username ${shownUsername}`}>@{shownUsername}</p>
            : email && !email.endsWith("@guest.orbit") && <p className="muted pf-sub">{email}</p>}
          {about?.bio ? <p className="pf-bio"><RichText text={about.bio} /></p> : <p className="pf-bio muted">No bio yet. <button type="button" className="link-btn" onClick={() => setTab("edit")}>Add one</button></p>}
          {about && about.hobbies.length > 0 && <ul className="person-tags" aria-label="Free time">{about.hobbies.map((t) => <li key={t}><RichText text={t} /></li>)}</ul>}
        </div>
      </header>

      <div className="pf-tabs"><GradientMenu className="gm-bar" label="Profile sections" captions tabs items={profileTabs(false, { posts: data.posts.length, reposts: data.reposts.length }, setTab, tab)} /></div>

      {(tab === "posts" || tab === "reposts" || tab === "clubs") && uid && <ProfileActivity tab={tab} userId={uid} isMe name={name} data={data} />}

      {tab === "edit" && (
        <>
      <AvatarPicker name={name} />

      <section className="pf-row" aria-label="Name">
        <span className="pf-k">Name</span>
        {editing ? (
          <form className="name-edit" onSubmit={saveName}>
            <label className="sr" htmlFor="name-edit">Your name</label>
            <input id="name-edit" autoFocus value={draft} maxLength={NAME_MAX} onChange={(e) => setDraft(e.target.value)} placeholder="Your name" />
            <button className="btn primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
            <button type="button" className="link-btn" onClick={() => { setEditing(false); setNameError(""); }}>Cancel</button>
            {nameError && <p className="error" role="alert">{nameError}</p>}
          </form>
        ) : (
          <>
            <b className="pf-v">{name}</b>
            <button type="button" className="link-btn" onClick={() => { setDraft(name); setEditing(true); }}>Change</button>
          </>
        )}
      </section>

      {supabase && username !== undefined && (
        <section className="track username-card" aria-label="Username">
          <div>
            <h2>Username</h2>
            {editingUser ? (
              <form className="name-edit" onSubmit={submitUsername}>
                <label className="sr" htmlFor="username-edit">Username</label>
                <span className="onb-at"><span aria-hidden="true">@</span><input id="username-edit" autoFocus value={userDraft} maxLength={USERNAME_MAX} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setUserDraft(normalizeUsername(e.target.value).replace(/[^a-z0-9_]/g, ""))} placeholder="username" /></span>
                <button className="btn primary" disabled={savingUser || !!checkUsername(userDraft)}>{savingUser ? "Saving…" : "Save"}</button>
                <button type="button" className="btn" onClick={() => { setEditingUser(false); setUserError(""); }}>Cancel</button>
                <p className={userError || (userDraft && checkUsername(userDraft)) ? "error" : "muted"} role={userError ? "alert" : undefined}>{userError || (userDraft && checkUsername(userDraft)) || "Letters, numbers and underscores. Nobody else can have the same one. You can also sign in with it."}</p>
              </form>
            ) : shownUsername ? (
              <p className="muted">@{shownUsername}. Friends use this to find you and add you to groups.</p>
            ) : (
              <p className="muted">You have not chosen one yet. Friends use it to find you and add you to groups.</p>
            )}
          </div>
          {!editingUser && <button type="button" className="btn" onClick={() => { setUserDraft(shownUsername ?? suggestUsername(name.split(" ")[0] ?? "")); setUserError(""); setEditingUser(true); }}><Pencil size={16} aria-hidden="true" />{shownUsername ? "Change" : "Choose username"}</button>}
        </section>
      )}

      {session && <AboutEditor userId={session.user.id} />}
      {session && !staff && <AlumniDetails userId={session.user.id} />}

        </>
      )}

      </>}

      {tab === "settings" && (
        <div className="st-page">
          <header className="st-top">
            <button type="button" className="ac-icon" aria-label="Back to profile" onClick={() => setTab("posts")}><ArrowLeft size={20} aria-hidden="true" /></button>
            <h2>Settings</h2>
          </header>
          <div className="st-body">
            <nav className="st-nav" aria-label="Settings sections">
              <div className="st-me"><Avatar name={name} id={uid} size={40} /><div><strong>{name}</strong>{shownUsername && <span>@{shownUsername}</span>}</div></div>
              {sections.map(([k, label, Icon]) => (
                <button key={k} type="button" aria-current={sub === k ? "page" : undefined} onClick={() => setSub(k)}><Icon size={17} aria-hidden="true" />{label}</button>
              ))}
            </nav>
            <div className="st-main">
      {sub === "account" && <>
      <h2 className="st-h">Account</h2>
      <p className="muted st-lede">Your sign-in details and recovery email.</p>
      {email && !email.endsWith("@guest.orbit") && <AccountCard email={email} username={shownUsername} />}
      {email && !email.endsWith("@guest.orbit") && supabase && <PersonalEmail schoolEmail={email} />}
      <section className="signout">
        <button type="button" className="btn" onClick={async () => { await signOut(); nav("/login", { replace: true }); }}><LogOut size={18} strokeWidth={1.9} aria-hidden="true" />{isGuest ? "Sign out and delete this guest" : "Sign out"}</button>
        {isGuest && <p className="muted">You are using a guest account. Guests cannot sign back in, so signing out removes it and everything you made.</p>}
      </section>
      </>}

      {sub === "campus" && <>
      <h2 className="st-h">Campus</h2>
      <p className="muted st-lede">{staff ? "Orbit uses this to ask for your work hours." : "Orbit uses this to ask for your classes and graduation."}</p>
      {uid && <KindSetting userId={uid} />}
      {uid && !staff && email && !email.endsWith("@guest.orbit") && supabase && <GraduationPanel userId={uid} compact />}
      </>}

      {sub === "help" && <>
      <h2 className="st-h">Help &amp; support</h2>
      <p className="muted st-lede">The rules and how your information is handled.</p>
      <section className="notif-card"><div className="notif-row"><Link to="/terms">Terms of use</Link></div><div className="notif-row"><Link to="/privacy">Privacy policy</Link></div></section>
      </>}

      {sub === "prefs" && <>
      <h2 className="st-h">Preferences</h2>
      <section className="notif-card" aria-label="Preferences">
        <div className="notif-row">
          <span>Appearance</span>
          <ThemeSegment />
        </div>
        {installable !== "installed" && installable !== "unavailable" && (
          installable === "can-install"
            ? <div className="notif-row"><span>Open Orbit like an app</span><button type="button" className="btn" onClick={() => void install()}>Install</button></div>
            : <div className="notif-row"><span>On iPhone: Share, then Add to Home Screen<small className="pref-hint">Orbit then opens like an app and can send alerts.</small></span></div>
        )}
        <div className="notif-row">
          <span id="n-active">Show when I am active<small className="pref-hint">A green orb by your name while Orbit is open. Off hides theirs too.</small></span>
          <button type="button" role="switch" aria-checked={showingActive} aria-labelledby="n-active" className="switch" onClick={() => { setShowActive(!showingActive); haptic("select"); }}><span /></button>
        </div>
        <div className="notif-row">
          <span id="n-haptics">Haptic feedback<small className="pref-hint">A small tap you can feel on phones.</small></span>
          <button type="button" role="switch" aria-checked={feel} aria-labelledby="n-haptics" className="switch" onClick={() => { setHaptics(!feel); haptic("success"); }}><span /></button>
        </div>
        <div className="notif-row">
          <span id="n-track">Track my streak and badges<small className="pref-hint">Counts active weeks on this device. No points or rankings.</small></span>
          <button type="button" role="switch" aria-checked={p.enabled} aria-labelledby="n-track" className="switch" onClick={() => progress.setEnabled(!p.enabled)}><span /></button>
        </div>
      </section>

      </>}
      {sub === "notifs" && <>
      <h2 className="st-h">Notifications</h2>
      <section className="notif-card" aria-label="Notifications">
        {([["hangouts", "Hangouts waiting for your answer"], ["reminders", "Reminders when they are due"], ["places", "Places on the map waiting for a vote"]] as const).map(([k, label]) => (
          <div className="notif-row" key={k}>
            <span id={`n-${k}`}>{label}</span>
            <button type="button" role="switch" aria-checked={nudges[k]} aria-labelledby={`n-${k}`} className="switch" onClick={() => uid && setNudge(uid, k, !nudges[k])}><span /></button>
          </div>
        ))}
        <div className="notif-row">
          <span id="n-device">Alert me on this device</span>
          <button type="button" role="switch" aria-checked={device.on} aria-labelledby="n-device" className="switch" onClick={toggleDevice} disabled={!device.supported}><span /></button>
        </div>
        {device.on && <div className="notif-row"><span>Check that it works</span><button type="button" className="btn" onClick={() => void testAlert()}>Send a test alert</button></div>}
        <div className="notif-row">
          <span id="n-email">Email me what I missed<small className="pref-hint">One email gathers what sat unread for a while.</small></span>
          <button type="button" role="switch" aria-checked={nudges.email !== false} aria-labelledby="n-email" className="switch" onClick={() => uid && setNudge(uid, "email", nudges.email === false)}><span /></button>
        </div>
        {nudges.email !== false && (
          <details className="notif-more">
            <summary>Choose what to email</summary>
            <div className="notif-sub" role="group" aria-label="What to email">
              {([["emailMessages", "Messages and group adds"], ["emailSocial", "Likes, comments, replies and friends"], ["emailCampus", "Campus and club news"], ["emailEvents", "Reminders for events I am going to"]] as const).map(([k, label]) => (
                <div className="notif-row" key={k}>
                  <span id={`n-${k}`}>{label}</span>
                  <button type="button" role="switch" aria-checked={nudges[k] !== false} aria-labelledby={`n-${k}`} className="switch" onClick={() => uid && setNudge(uid, k, nudges[k] === false)}><span /></button>
                </div>
              ))}
              <div className="notif-row">
                <span id="n-emailDaily">One email a day at most</span>
                <button type="button" role="switch" aria-checked={nudges.emailDaily === true} aria-labelledby="n-emailDaily" className="switch" onClick={() => uid && setNudge(uid, "emailDaily", nudges.emailDaily !== true)}><span /></button>
              </div>
            </div>
          </details>
        )}
        {!pushSupported() && <p className="muted notif-note">Alerts only reach you while Orbit is open in a tab or window.</p>}
      </section>
      </>}

      {sub === "prefs" && p.enabled && (
        <section className="orbit-you" aria-label="Your Orbit">
          <h2>Your Orbit</h2>
          <div className="streak-card">
            <span className="streak-flame" aria-hidden="true"><Flame size={28} strokeWidth={1.75} /></span>
            <div>
              <strong>{weeks === 0 ? "No active weeks yet" : `${weeks} active week${weeks === 1 ? "" : "s"} in a row`}</strong>
              <p>A week counts when you post, reply, make a plan, say Yes, or check in.</p>
            </div>
          </div>
          {earned.length === 0 ? (
            <p className="muted">Badges show up here as you go.</p>
          ) : (
            AREAS.map((a) => {
              const list = badges.filter((b) => b.area === a && earned.includes(b.id));
              return list.length === 0 ? null : (
                <div key={a} className="badge-area">
                  <h3>{a}</h3>
                  <ul>
                    {list.map((b) => (
                      <li key={b.id}><BadgeIcon icon={b.icon} area={b.area} /><strong>{b.name}</strong><span>{b.hint}</span></li>
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </section>
      )}

      {sub === "privacy" && <>
      <h2 className="st-h">Privacy &amp; security</h2>
      <p className="muted st-lede">Who you have blocked, and deleting your account.</p>
      {safetyLive && blocked.length > 0 && (
        <section className="blocked-card" aria-label="Blocked people">
          <h2>Blocked people</h2>
          <p className="muted">You do not see each other's posts, comments, messages or plans.</p>
          <ul className="friend-list">
            {blocked.map((b) => (
              <li key={b.id} className="friend-row">
                <strong className="grow">{b.name}</strong>
                <button type="button" className="btn" onClick={async () => { const problem = await safetyActions.unblock(b.id); if (problem) notice.show({ icon: "alert", title: "Could not unblock", message: problem }); else notice.show({ icon: "pin", title: `${b.name} is unblocked`, message: "You can see each other again.", ms: 4000 }); }}>Unblock</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="danger-zone" aria-label="Delete account">
        {deleting === "idle" ? (
          <button type="button" className="btn danger" onClick={() => { setDeleting("asking"); setDeleteError(""); }}><Trash2 size={18} strokeWidth={1.9} aria-hidden="true" />Delete my account</button>
        ) : (
          <div className="danger-confirm" role="alertdialog" aria-labelledby="del-title" aria-describedby="del-text">
            <h2 id="del-title">Delete your account?</h2>
            <p id="del-text" className="muted">This removes your profile and everything you made: your messages, plans, chores and reminders. It cannot be undone. Groups you started stay with the friends who are still in them.</p>
            {deleteError && <p className="error" role="alert">{deleteError}</p>}
            <div className="danger-actions">
              <button type="button" className="btn danger" disabled={deleting === "working"} onClick={async () => {
                setDeleting("working");
                const problem = await deleteAccount();
                if (problem) { setDeleteError(problem); setDeleting("asking"); return; }
                nav("/login", { replace: true });
              }}>{deleting === "working" ? "Deleting…" : "Yes, delete everything"}</button>
              <button type="button" className="btn" disabled={deleting === "working"} onClick={() => setDeleting("idle")}>Keep my account</button>
            </div>
          </div>
        )}
      </section>
      </>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
