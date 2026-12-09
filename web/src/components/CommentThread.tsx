import AlumBadge from "./AlumBadge";
import { useEffect, useRef, useState, type FormEvent } from "react";
import PersonName from "./PersonName";
import Avatar from "./Avatar";
import { useAuth } from "../lib/auth";
import { loadProfile } from "../lib/profile";
import { AttachButton, AttachPreview, useAttachment } from "./Attach";
import EmojiButton from "./EmojiButton";
import RichText from "./RichText";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { ancestorsOf, directReplies, replyCount, topLevel } from "../lib/commentThread";
import type { Comment } from "../lib/feedData";
import { enter } from "../lib/motion";
import PersonLink from "./PersonLink";
import VerifiedBadge from "./VerifiedBadge";
import { useVerified } from "../lib/verified";
import SafetyMenu from "./SafetyMenu";
import { ago } from "../lib/dayWords";


type Props = {
  /** The post these comments are on (so a report can point at it). */
  postId: string;
  comments: Comment[];
  /** Post a comment straight on the post. */
  onComment: (text: string) => Promise<void> | void;
  /** Post a reply to the comment with this id. */
  onReply: (parentId: string, text: string) => Promise<void> | void;
};

/** The comments on a post, one level at a time, like Twitter or Instagram. Comments on the post are listed as cards; each has a reply icon with a
 *  count. Pressing it opens that comment's thread: the comment on top, a box to reply to it, and its replies as cards of their own, each with
 *  their own reply icon, so you can keep going down. Back goes up one level. */
export default function CommentThread({ postId, comments, onComment, onReply }: Props) {
  const isVerified = useVerified();
  const reduce = useReducedMotion();
  const myId = useAuth().session?.user.id;
  const [focusId, setFocusId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const att = useAttachment();
  const commentInput = useRef<HTMLTextAreaElement>(null);
  const [sending, setSending] = useState(false);

  const focus = focusId ? comments.find((c) => c.id === focusId) : undefined;
  // If the comment you were looking at is deleted, go back to the list.
  useEffect(() => { if (focusId && !focus) setFocusId(null); }, [focusId, focus]);

  const parent = focus?.parent_id ? comments.find((c) => c.id === focus.parent_id) : undefined;
  const above = focus ? ancestorsOf(comments, focus.id) : [];
  const shown = focus ? directReplies(comments, focus.id) : topLevel(comments);

  const open = (id: string) => { setFocusId(id); setText(""); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const t = att.compose(text).trim();
    if (!t || sending) return;
    setSending(true);
    try { if (focus) await onReply(focus.id, t); else await onComment(t); setText(""); att.clear(); } finally { setSending(false); }
  }

  /** One comment or reply as a card: who, when, what they said, and the reply icon with how many replies it has. */
  const card = (c: Comment, kind: "item" | "focus" | "context" = "item") => {
    const n = replyCount(comments, c.id);
    return (
      <article key={c.id} className={"cmt-card" + (kind === "focus" ? " focus" : kind === "context" ? " context" : "")}>
        <div className="cmt-head">
          <PersonLink id={c.user_id} className="who-link"><Avatar name={c.author_name} id={c.user_id} size={40} className="ct-av" /></PersonLink>
          <span className="cmt-who"><PersonLink id={c.user_id} className="who-link"><strong><PersonName id={c.user_id} fallback={c.author_name} /></strong></PersonLink><AlumBadge id={c.user_id} />{isVerified(c.user_id) && <VerifiedBadge label="Verified campus staff" />}<span className="cmt-dot" aria-hidden="true">•</span><span className="cmt-when">{ago(c.created_at)}</span></span>
          <SafetyMenu userId={c.user_id} name={c.author_name} postId={postId} commentId={c.id} context="comment" />
        </div>
        <p className="cmt-body"><RichText text={c.body} /></p>
        {kind !== "focus" && (
          <div className="cmt-actions">
            <button type="button" className="cmt-reply" aria-label={n === 0 ? `Reply to ${c.author_name}` : `${n} ${n === 1 ? "reply" : "replies"} to ${c.author_name}. Open the thread`} onClick={() => open(c.id)}>
              <ChevronDown size={15} aria-hidden="true" />{n === 0 ? "Reply" : n === 1 ? "1 reply" : `${n} replies`}
            </button>
          </div>
        )}
      </article>
    );
  };

  // The new view replaces the old one at once (so it can never get stuck waiting on an animation) and eases in.
  const slide = reduce ? { initial: { opacity: 0 }, animate: { opacity: 1 } } : { initial: { opacity: 0, x: 14 }, animate: { opacity: 1, x: 0, transition: enter } };

  const composer = (
    <form className="ct-compose" onSubmit={submit}>
      <Avatar name={(myId && loadProfile(myId)?.name) || "You"} id={myId} size={40} className="ct-av" />
      <div className="ct-box">
        <div className="ct-field">
          <textarea ref={commentInput} rows={2} aria-label={focus ? `Reply to ${focus.author_name}` : "Write a reply"} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void submit(e as unknown as FormEvent); } else if (e.key === "Escape") { e.currentTarget.blur(); } }} placeholder={focus ? `Reply to ${focus.author_name}…` : "Write a reply"} />
          {/* Tapping a button keeps the cursor in the box, so the box does not shrink from under your finger. The emoji picker is drawn elsewhere and is left alone. */}
          <div className="ct-tools" onMouseDown={(e) => { if (e.currentTarget.contains(e.target as Node)) e.preventDefault(); }}>
            <EmojiButton value={text} onChange={setText} inputRef={commentInput} max={500} />
            <AttachButton a={att} />
          </div>
        </div>
        <AttachPreview a={att} />
      </div>
      <button className="ct-post" data-ready={(text.trim() || att.has) && !sending ? "" : undefined} disabled={(!text.trim() && !att.has) || sending}>{sending ? "Posting…" : "Reply"}</button>
    </form>
  );

  return (
    <motion.div key={focusId ?? "list"} className="cmt-view" {...slide}>
        {focus ? (
          <>
            <button type="button" className="cmt-back" onClick={() => setFocusId(parent?.id ?? null)}>
              <ArrowLeft size={16} aria-hidden="true" />{parent ? `Back to ${parent.author_name}'s reply` : "All replies"}
            </button>
            {above.map((a) => card(a, "context"))}
            {card(focus, "focus")}
            {composer}
            {shown.length === 0
              ? <p className="cmt-empty">No replies yet. Start the thread.</p>
              : <section className="cmt-list" aria-label={`Replies to ${focus.author_name}`}>{shown.map((c) => card(c))}</section>}
          </>
        ) : (
          <>
            <h4 className="ct-title">Replies{comments.length > 0 && <span>{comments.length}</span>}</h4>
            {composer}
            {shown.length > 0 && <section className="cmt-list" aria-label="Replies">{shown.map((c) => card(c))}</section>}
          </>
        )}
    </motion.div>
  );
}
