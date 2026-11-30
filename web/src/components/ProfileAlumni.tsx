import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MessageSquare } from "lucide-react";
import { useAlumniList } from "../lib/alumni";
import { useAuth } from "../lib/auth";
import { useCampusOrgs } from "../lib/campusOrgs";
import { clubsByPerson } from "../lib/alumniClubs";
import { dmActions } from "../lib/dms";

/** On a graduate's profile: where they are now (if they said), the clubs you share, and a way to write to them. Writing is an ordinary message
 *  request: they can reply, delete it or leave it. Nothing shows for anyone who is not a graduate in alumni search.
 *  `friends` already have a Message button on the profile, so it is not repeated for them. */
export default function ProfileAlumni({ id, friends = false }: { id: string; friends?: boolean }) {
  const nav = useNavigate();
  const { session } = useAuth();
  const { list } = useAlumniList(!!id, session?.user.id);
  const { orgs } = useCampusOrgs();
  const shared = useMemo(() => (clubsByPerson(orgs).get(id) ?? []).filter((c) => c.mine).map((c) => c.name), [orgs, id]);
  const [busy, setBusy] = useState(false);
  const a = list.find((x) => x.id === id);
  if (!a) return null;
  const work = a.company || a.field;
  const role = [a.jobTitle, a.industry].filter(Boolean).join(" · ");
  if (friends && !work && !role && !a.about) return null;
  const write = async () => {
    setBusy(true);
    const thread = await dmActions.start(id); // says why if it cannot (for example the daily limit)
    setBusy(false);
    if (thread) nav("/app/messages", { state: { thread } });
  };
  return (
    <section className="pv-alum" aria-labelledby="pv-alum-h">
      <h2 id="pv-alum-h">{work || role || a.about ? "Where they are now" : `Graduated in ${a.gradYear}`}</h2>
      {work && <p className="pv-alum-where">{work}</p>}
      {role && <p className="pv-alum-role">{role}</p>}
      {a.field && a.company && <p className="pv-alum-role">Studied {a.field}</p>}
      {a.about && <p className="pv-alum-about">{a.about}</p>}
      {shared.length > 0 && <p className="al-req-shared">You are both in {shared.slice(0, 2).join(" and ")}</p>}
      {!friends && (
        <>
          <div className="al-actions"><button type="button" className="btn sm" disabled={busy} onClick={() => void write()}><MessageSquare size={14} aria-hidden="true" /> {busy ? "Opening…" : "Send a message"}</button></div>
          <p className="pv-alum-role">It arrives as a message request. They may or may not reply.</p>
        </>
      )}
    </section>
  );
}
