import AlumBadge from "../components/AlumBadge";
import ProfileAlumni from "../components/ProfileAlumni";
import { useEffect, useState } from "react";
import { usePerson } from "../lib/directory";
import Avatar from "../components/Avatar";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Check, MessageSquare, UserCheck, UserPlus, X } from "lucide-react";
import { useAuth } from "../lib/auth";
import { supabase } from "../lib/supabase";
import { friendActions, useRelation } from "../lib/friends";
import { dmActions } from "../lib/dms";
import SafetyMenu from "../components/SafetyMenu";
import RichText from "../components/RichText";
import GradientMenu from "../components/GradientMenu";
import ProfileActivity, { profileTabs, useProfileRows } from "../components/ProfileActivity";

type Profile = { name: string; username: string | null; tenure: string | null; interests: string[]; bio: string; hobbies: string[] };

const TENURE: Record<string, string> = { staff: "Works here",
  "first-semester": "First semester", "first-year": "First year", "second-year": "Second year",
  "third-year": "Third year", "fourth-plus": "Fourth year or longer", graduate: "Graduate student",
};

/** Demo only: the made-up student behind the demo's friend request and notifications. */
const DEMO_PROFILE: Profile = { name: "Cam", username: "cam", tenure: "third-year", interests: ["Meeting people", "Study groups"], hobbies: ["Gym", "Basketball", "Movies", "Art"], bio: "Usually somewhere between class, coffee, and a random adventure. Into good music, late-night conversations, exploring new places, and meeting interesting people. Always down for spontaneous plans." };

/** Another student's profile: who they are, and the button to become friends. Reached by tapping their name or picture anywhere. */
export default function Person() {
  const { id = "" } = useParams();
  const { session } = useAuth();
  const nav = useNavigate();
  const me = session?.user.id;
  const { relation, requestId } = useRelation(me, id);
  const [loaded, setProfile] = useState<Profile | null | undefined>(undefined);
  const live = usePerson(id);
  const profile: Profile | null | undefined = loaded ? { ...loaded, name: live?.name ?? loaded.name, username: live?.username ?? loaded.username, bio: live?.bio ?? loaded.bio, hobbies: live?.hobbies ?? loaded.hobbies } : loaded;
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [tab, setTab] = useState<"posts" | "reposts" | "clubs">("posts");
  const data = useProfileRows(id);

  useEffect(() => {
    let alive = true;
    setProfile(undefined); setSure(false);
    if (!supabase) { setProfile(id.startsWith("demo-") ? DEMO_PROFILE : null); return; }
    // "kind" is asked for on its own: a database without that column yet must still show the profile.
    Promise.all([supabase.from("student_profiles").select("display_name,username,tenure,interests,bio,hobbies").eq("user_id", id).maybeSingle(), supabase.from("student_profiles").select("kind").eq("user_id", id).maybeSingle()]).then(([{ data }, k]) => {
      if (!alive) return;
      const r = data as { display_name: string; username: string | null; tenure: string | null; interests: string[] | null; bio: string | null; hobbies: string[] | null } | null;
      setProfile(r ? { name: r.display_name, username: r.username, tenure: (k.data as { kind?: string } | null)?.kind === "staff" ? "staff" : r.tenure, interests: r.interests ?? [], bio: r.bio ?? "", hobbies: r.hobbies ?? [] } : null);
    }, () => { if (alive) setProfile(null); });
    return () => { alive = false; };
  }, [id]);

  async function act(job: () => Promise<boolean | void>) { setBusy(true); try { await job(); } finally { setBusy(false); } }

  if (me && id === me) return <Navigate to="/app/profile" replace />;
  if (profile === undefined) return <div className="page"><div className="skeleton sk-card" aria-busy="true" aria-label="Loading profile" /></div>;
  if (profile === null) {
    return (
      <div className="page">
        <h1 className="sr">Profile</h1>
        <div className="person-card"><h2>We could not find that student</h2><p className="muted">They may not be on your campus, or they have left Orbit.</p><Link to="/app/feed" className="btn">Back to Home</Link></div>
      </div>
    );
  }

  return (
    <div className="page">
      <h1 className="sr">{profile.name}</h1>
      <section className="pv-head" aria-label="About">
        <Avatar name={profile.name} id={id} size={96} className="pv-av" />
        <div className="pv-main">
          <div className="pv-name"><h2>{profile.name}<AlumBadge id={id} /></h2><SafetyMenu userId={id} name={profile.name} context="profile" onBlocked={() => nav("/app/feed")} /></div>
          {(profile.username || profile.tenure) && <p className="pv-meta">{[profile.username && `@${profile.username}`, profile.tenure && (TENURE[profile.tenure] ?? profile.tenure)].filter(Boolean).join(" · ")}</p>}
          {profile.bio && <p className="pv-bio"><RichText text={profile.bio} /></p>}
          {!profile.bio && profile.hobbies.length === 0 && relation === "self" && <p className="pv-meta">You have not added a bio yet. <Link to="/app/profile">Add one in your profile</Link>.</p>}

          <div className="pv-actions">
            {relation === "self" && <Link to="/app/profile" className="btn">Edit your profile</Link>}
            {relation === "none" && <button type="button" className="btn primary" disabled={busy} onClick={() => act(async () => { const r = await friendActions.request(id); if (friendActions.tell(r.message, "Could not send the request")) return true; })}><UserPlus size={18} aria-hidden="true" />Add friend</button>}
            {relation === "outgoing" && (<>
              <button type="button" className="btn" disabled><Check size={18} aria-hidden="true" />Request sent</button>
              <button type="button" className="btn" disabled={busy} onClick={() => act(async () => { friendActions.tell(await friendActions.cancel(id), "Could not cancel"); })}>Cancel request</button>
            </>)}
            {relation === "incoming" && requestId && (<>
              <button type="button" className="btn primary" disabled={busy} onClick={() => act(async () => { friendActions.tell(await friendActions.accept(requestId), "Could not accept"); })}><Check size={18} aria-hidden="true" />Accept request</button>
              <button type="button" className="btn" disabled={busy} onClick={() => act(async () => { friendActions.tell(await friendActions.ignore(requestId), "Could not ignore"); })}><X size={18} aria-hidden="true" />Ignore</button>
            </>)}
            {relation === "friends" && (<>
              <button type="button" className="btn primary" disabled={busy} onClick={() => act(async () => { const t = await dmActions.start(id); if (t) nav("/app/messages", { state: { thread: t } }); })}><MessageSquare size={18} aria-hidden="true" />Message</button>
              {sure
                ? <button type="button" className="btn danger" disabled={busy} onClick={() => act(async () => { friendActions.tell(await friendActions.remove(id), "Could not unfriend"); setSure(false); })}>Yes, unfriend {profile.name}</button>
                : <button type="button" className="btn" aria-label={`Friends with ${profile.name}. Press to unfriend.`} onClick={() => setSure(true)}><UserCheck size={18} aria-hidden="true" />Friends</button>}
              {sure && <button type="button" className="btn" onClick={() => setSure(false)}>Keep as friends</button>}
            </>)}
          </div>
        </div>
      </section>
      <ProfileAlumni id={id} friends={relation === "friends"} />

      {(profile.hobbies.length > 0 || profile.interests.length > 0) && (
        <div className="pv-groups">
          {profile.hobbies.length > 0 && <section><h3>In their free time</h3><ul className="pv-tags" aria-label="Free time">{profile.hobbies.map((t) => <li key={t}><RichText text={t} /></li>)}</ul></section>}
          {profile.interests.length > 0 && <section><h3>Here for</h3><ul className="pv-tags" aria-label="Interests">{profile.interests.map((t) => <li key={t}>{t}</li>)}</ul></section>}
        </div>
      )}

      <div className="pf-tabs"><GradientMenu className="gm-bar" label="Profile sections" captions items={profileTabs(false, { posts: data.posts.length, reposts: data.reposts.length }, (t) => setTab(t as "posts" | "reposts" | "clubs"), tab)} /></div>
      <ProfileActivity tab={tab} userId={id} isMe={false} name={profile.name} data={data} />
    </div>
  );
}
