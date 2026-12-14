import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Plus, Search, X } from "lucide-react";
import Avatar from "./Avatar";
import { useFriends } from "../lib/friends";
import { useHang, YOU } from "../lib/hangouts";
import { useSpace } from "../lib/roommates";
import { useCampusOrgs } from "../lib/campusOrgs";
import { buildPeopleSets, everyone, type PeopleSet, type Pick, type SetKey } from "../lib/peopleSets";

const paint = (name: string) => {
  let h = 0;
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const a = [12, 32, 150, 185, 212, 345][h % 6];
  return `hsl(${a} 42% 36%)`;
};
const initial = (n: string) => n.trim().slice(0, 1).toUpperCase() || "?";

const isProfileId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id);

/** Friends, dorm mates, circles and hangout groups, ready to pick from. */
export function usePeopleSets(exclude: string[] = []): PeopleSet[] {
  const { friends } = useFriends();
  const { groups } = useHang();
  const space = useSpace();
  const { orgs } = useCampusOrgs();
  const key = exclude.join("|");
  return useMemo(() => buildPeopleSets({
    friends: friends.map((f) => ({ id: f.id, name: f.name })),
    dorm: space?.members ?? [],
    circles: orgs.filter((o) => o.kind === "circle" && (o.mine || o.myJoin === "member")).map((o) => ({ name: o.name, people: [...o.members.map((m) => m.name), ...o.clubMembers.map((m) => m.name)] })),
    groups: groups.map((g) => ({ name: g.name, members: g.members })),
    exclude: [YOU, "You", ...exclude],
  }), [friends, groups, space, orgs, key]); // eslint-disable-line react-hooks/exhaustive-deps
}

type Props = {
  label?: string;
  /** Who can be picked. Defaults to everyone in the sets. */
  people: Pick[];
  sets?: PeopleSet[];
  isOn: (p: Pick) => boolean;
  /** Choose or un-choose someone. Left out, people are shown but cannot be changed (they are already in). */
  onToggle: (p: Pick) => void;
  /** People already in, who cannot be taken out here. */
  locked?: (p: Pick) => boolean;
  /** The dashed Add circle: type a name (or username) to bring in someone who is not listed. Resolves to a message when it did not work. */
  onAddNew?: (text: string) => Promise<string | null | void> | string | null | void;
  addPlaceholder?: string;
  /** Picked people move to the front, and the dashed Add circle opens a searchable list of everyone. */
  directory?: boolean;
  /** With `directory`: how many faces sit in the row. Everyone picked always does. */
  max?: number;
  /** A line under each name, such as whether they are free. */
  sub?: (p: Pick) => string;
};

/** A row of round faces with names. People who are in are in colour with their name bold; people you could add are dimmed with a small plus. Tap to switch. */
export default function MemberPicker({ label = "Participants", people, sets = [], isOn, onToggle, locked, onAddNew, addPlaceholder = "Name or @username", directory = false, max = 5, sub }: Props) {
  const [filter, setFilter] = useState<SetKey | "all">("all");
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const shown = filter === "all" ? people : people.filter((p) => sets.find((s) => s.key === filter)?.people.some((x) => x.name === p.name));
  const ons = shown.filter(isOn).length;
  const still = useReducedMotion();
  const box = useRef<HTMLElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const [look, setLook] = useState<{ left: number } | null>(null);
  const [find, setFind] = useState("");
  // Picked first, each side keeping its own order, so a tap slides someone across.
  const row = directory ? [...shown.filter(isOn), ...shown.filter((p) => !isOn(p))].slice(0, Math.max(max, ons)) : shown;
  const found = people.filter((p) => p.name.toLowerCase().includes(find.trim().toLowerCase()));
  const face = (p: Pick, size: number) => (isProfileId(p.id) ? <Avatar name={p.name} id={p.id} size={size} /> : <b aria-hidden="true">{initial(p.name)}</b>);

  useEffect(() => {
    if (!look) return;
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setLook(null); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [look]);

  /** Open the list under the Add circle, kept inside the row's width. */
  const openList = () => {
    if (look) { setLook(null); return; }
    const outer = box.current?.getBoundingClientRect(), at = addButton.current?.getBoundingClientRect();
    setFind("");
    setLook({ left: outer && at ? Math.max(0, Math.min(at.left - outer.left, outer.width - 320)) : 0 });
  };

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!onAddNew || !text.trim()) return;
    const problem = await onAddNew(text.trim());
    if (problem) { setError(problem); return; }
    setText(""); setError(""); setAdding(false);
  }

  return (
    <section className={directory ? "mp dir" : "mp"} aria-label={label} ref={box} onKeyDown={(e) => { if (e.key === "Escape" && look) { e.stopPropagation(); setLook(null); addButton.current?.focus(); } }}>
      <header className="mp-head">
        <h3>{label}{ons > 0 && <span>{ons}</span>}</h3>
        {sets.length > 1 && (
          <div className="mp-sets" role="tablist" aria-label="Where to look">
            <button type="button" role="tab" aria-selected={filter === "all"} onClick={() => setFilter("all")}>Everyone</button>
            {sets.map((s) => <button key={s.key} type="button" role="tab" aria-selected={filter === s.key} onClick={() => setFilter(s.key)}>{s.label}</button>)}
          </div>
        )}
      </header>
      <ul className="mp-row">
        {row.map((p) => {
          const on = isOn(p), fixed = !!locked?.(p);
          return (
            <motion.li key={p.id} layout={directory && !still ? "position" : false} transition={{ type: "spring", stiffness: 500, damping: 40 }}>
              <button type="button" className="mp-person" aria-pressed={on} disabled={fixed} data-on={on ? "" : undefined} title={directory ? undefined : fixed ? `${p.name} is in already` : on ? `Take ${p.name} out` : `Add ${p.name}`} onClick={() => onToggle(p)}>
                <span className="mp-face" style={{ background: paint(p.name) }}>
                  {face(p, 56)}
                  {!on && <i className="mp-plus" aria-hidden="true"><Plus size={12} strokeWidth={3} /></i>}
                  {on && !fixed && !directory && <i className="mp-tick" aria-hidden="true"><Check size={11} strokeWidth={3.4} /></i>}
                </span>
                <span className="mp-name" data-sub={sub?.(p) || undefined}>{directory ? p.name.split(" ")[0] : p.name}</span>
                {sub && <small className="mp-sub" data-sub={sub(p)}>{sub(p) || "\u00a0"}</small>}
              </button>
            </motion.li>
          );
        })}
        {directory && !people.every((p) => locked?.(p)) && (
          <motion.li layout={!still ? "position" : false}>
            <button type="button" ref={addButton} className="mp-person mp-add" aria-haspopup="dialog" aria-expanded={!!look} onClick={openList}>
              <span className="mp-face">{look ? <X size={20} aria-hidden="true" /> : <Plus size={22} aria-hidden="true" />}</span>
              <span className="mp-name">Add</span>
            </button>
          </motion.li>
        )}
        {onAddNew && (
          <li>
            <button type="button" className="mp-person mp-add" aria-expanded={adding} onClick={() => { setAdding((v) => !v); setError(""); }}>
              <span className="mp-face"><Plus size={22} aria-hidden="true" /></span>
              <span className="mp-name">Add</span>
            </button>
          </li>
        )}
      </ul>
      {look && (
        <div className="mp-pop" role="dialog" aria-label="Everyone you can add" style={{ left: look.left }}>
          <label className="mp-search"><Search size={16} aria-hidden="true" /><input autoFocus type="search" value={find} placeholder="Search people..." aria-label="Search people" onChange={(e) => setFind(e.target.value)} /></label>
          <ul>
            {found.map((p) => (
              <li key={p.id}>
                <button type="button" aria-pressed={isOn(p)} disabled={!!locked?.(p)} data-on={isOn(p) ? "" : undefined} onClick={() => onToggle(p)}>
                  <span className="mp-mini" style={{ background: paint(p.name) }}>{face(p, 36)}</span>
                  <span><b>{p.name}</b>{sub && sub(p) && <small>{sub(p)}</small>}</span>
                  <i aria-hidden="true">{isOn(p) && <Check size={13} strokeWidth={3} />}</i>
                </button>
              </li>
            ))}
          </ul>
          {found.length === 0 && <p className="muted">Nobody by that name.</p>}
        </div>
      )}
      {shown.length === 0 && !onAddNew && <p className="muted mp-none">Nobody here yet.</p>}
      {adding && onAddNew && (
        <form className="mp-form" onSubmit={add}>
          <label className="sr" htmlFor="mp-new">Add someone</label>
          <input id="mp-new" autoFocus value={text} maxLength={30} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder={addPlaceholder} onChange={(e) => { setText(e.target.value); setError(""); }} />
          <button className="btn sm primary" disabled={!text.trim()}>Add</button>
          {error && <p className="error" role="alert">{error}</p>}
        </form>
      )}
    </section>
  );
}

export { everyone };
