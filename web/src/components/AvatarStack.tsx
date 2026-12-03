import { useState } from "react";
import Avatar from "./Avatar";
import { Link } from "react-router-dom";
import { gradientFor } from "../lib/look";
import { useAuth } from "../lib/auth";

export type StackPerson = { name: string; /** Their profile id, when they have one: the face then opens their profile. */ id?: string };

/** Overlapping round faces with "+N" for the rest. Point at the stack and the faces spread apart; point at a face and it lifts, with its name in a pill above.
 *  A face with a profile id takes you to that person's profile when you click it. People who are online get a small green dot. */
export default function AvatarStack({ names = [], people, max = 4, size = 28, online = [], label, expandable = false, links = true }: {
  names?: string[]; people?: StackPerson[]; max?: number; size?: number; online?: string[]; label?: string;
  /** Tapping the +N bubble opens the whole row, and a dash closes it again. */ expandable?: boolean;
  /** Off where the stack sits inside something already clickable: the pictures show, the faces are not links. */ links?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const myId = useAuth().session?.user.id;
  const list: StackPerson[] = (people ?? names.map((name) => ({ name }))).filter((p) => p.name);
  const shown = expandable && open ? list : list.slice(0, max);
  const more = list.length - shown.length;
  const on = new Set(online);
  return (
    <span className="avs" style={{ ["--s" as string]: `${size}px` }} role={expandable ? undefined : "img"} aria-label={expandable ? undefined : label ?? `${list.length} ${list.length === 1 ? "person" : "people"}: ${list.map((p) => p.name).join(", ")}`}>
      {shown.map((p, i) => {
        const cls = "avs-face" + (i >= max ? " avs-in" : "");
        const style = { background: gradientFor(p.name), zIndex: shown.length - i };
        const inner = (
          <>
            <Avatar name={p.name} id={p.id} size={size} className="avs-av" />
            {on.has(p.name) && <span className="avs-on" aria-hidden="true" />}
          </>
        );
        return p.id && links
          ? <Link key={p.name + i} to={p.id === myId ? "/app/profile" : `/app/people/${p.id}`} className={cls + " avs-link"} data-name={p.name} style={style} aria-label={`${p.name}, open profile`}>{inner}</Link>
          : <i key={p.name + i} className={cls} data-name={p.name} style={style}>{inner}</i>;
      })}
      {expandable && list.length > max
        ? <button type="button" className="avs-face avs-more avs-btn" data-name={open ? "Show fewer" : list.slice(max).map((p) => p.name).join(", ")} aria-expanded={open} aria-label={open ? "Show fewer people" : `Show all ${list.length} people`} onClick={() => setOpen((v) => !v)}>{open ? "–" : `+${list.length - max}`}</button>
        : more > 0 && <i className="avs-face avs-more" data-name={list.slice(max).map((p) => p.name).join(", ")} aria-hidden="true">+{more}</i>}
    </span>
  );
}
