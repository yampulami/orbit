import { useEffect, useState } from "react";
import Avatar from "./Avatar";
import { Check, Link2, Mail, MessageSquare, Share2, X } from "lucide-react";
import { dmActions } from "../lib/dms";
import { friendsLive, useFriends } from "../lib/friends";
import { notice } from "../lib/notice";

type Props = {
  /** What is being shared: the words, who wrote them, and a link back to it. */
  text: string; author: string; url: string;
  /** The button that opened it: the menu opens right beside it instead of covering the page. */
  anchor?: DOMRect | null;
  onClose: () => void;
};

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** Pure: where each place takes the shared words and link. */
export function shareTargets(text: string, author: string, url: string) {
  const line = `${clip(text, 200)} (${author} on Orbit)`;
  const q = encodeURIComponent;
  return {
    email: `mailto:?subject=${q(`${author} on Orbit`)}&body=${q(`${line}\n\n${url}`)}`,
    x: `https://twitter.com/intent/tweet?text=${q(line)}&url=${q(url)}`,
    whatsapp: `https://wa.me/?text=${q(`${line} ${url}`)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${q(url)}`,
    telegram: `https://t.me/share/url?url=${q(url)}&text=${q(line)}`,
    reddit: `https://www.reddit.com/submit?url=${q(url)}&title=${q(line)}`,
  };
}

/** Share a post: send it to a friend in a message, email it, copy the link, or open it in another app. */
export default function ShareMenu({ text, author, url, anchor, onClose }: Props) {
  const W = 340;
  const vw = typeof window === "undefined" ? 1200 : window.innerWidth;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  const left = Math.max(12, Math.min((anchor?.left ?? (vw - W) / 2), vw - W - 12));
  const below = anchor ? vh - anchor.bottom > 400 : true;
  const pos = anchor
    ? (below ? { top: anchor.bottom + 8 } : { bottom: vh - anchor.top + 8 })
    : { top: Math.max(12, (vh - 420) / 2) };
  const { friends } = useFriends();
  const [picking, setPicking] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const t = shareTargets(text, author, url);
  const canNative = typeof navigator !== "undefined" && "share" in navigator;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { notice.show({ icon: "alert", title: "Could not copy", message: "Select the link and copy it by hand." }); }
  }
  async function toFriend(id: string, name: string) {
    const thread = await dmActions.start(id);
    if (!thread) { notice.show({ icon: "alert", title: "Could not open that chat", message: "Try again in a moment." }); return; }
    dmActions.send(thread, `${clip(text, 300)}\n${url}`);
    setSent((l) => [...l, id]);
    notice.show({ icon: "pin", title: `Sent to ${name}`, message: "It is in your messages.", ms: 2500 });
  }

  const open = (href: string) => window.open(href, "_blank", "noopener,noreferrer");

  return (
    <div className="share-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="share-pop" style={{ ...pos, left, width: Math.min(W, vw - 24) }} role="dialog" aria-label="Share this post">
        <header className="share-head">
          <h2>Share</h2>
          <button type="button" className="ac-icon" aria-label="Close" onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </header>
        <blockquote className="share-quote"><strong>{author}</strong><span>{clip(text, 90)}</span></blockquote>

        <div className="share-link">
          <input readOnly aria-label="Link to this post" value={url} onFocus={(e) => e.currentTarget.select()} />
          <button type="button" className="btn sm" onClick={() => void copy()}>{copied ? <><Check size={14} aria-hidden="true" /> Copied</> : <><Link2 size={14} aria-hidden="true" /> Copy</>}</button>
        </div>

        <div className="share-grid">
          {friendsLive && <button type="button" className="share-opt" aria-expanded={picking} onClick={() => setPicking((v) => !v)}><span className="share-ic"><MessageSquare size={20} aria-hidden="true" /></span>Message</button>}
          <button type="button" className="share-opt" onClick={() => open(t.email)}><span className="share-ic"><Mail size={20} aria-hidden="true" /></span>Email</button>
          <button type="button" className="share-opt" onClick={() => open(t.whatsapp)}><span className="share-ic">W</span>WhatsApp</button>
          <button type="button" className="share-opt" onClick={() => open(t.x)}><span className="share-ic">X</span>X</button>
          <button type="button" className="share-opt" onClick={() => open(t.facebook)}><span className="share-ic">f</span>Facebook</button>
          <button type="button" className="share-opt" onClick={() => open(t.telegram)}><span className="share-ic">T</span>Telegram</button>
          <button type="button" className="share-opt" onClick={() => open(t.reddit)}><span className="share-ic">r</span>Reddit</button>
          {canNative && <button type="button" className="share-opt" onClick={() => { void navigator.share({ text: `${clip(text, 200)} (${author} on Orbit)`, url }).catch(() => undefined); }}><span className="share-ic"><Share2 size={20} aria-hidden="true" /></span>More</button>}
        </div>

        {picking && friendsLive && (
          <div className="share-friends">
            <h3>Send to a friend</h3>
            {friends.length === 0 ? <p className="muted">Add friends first, and you can send them posts here.</p> : (
              <ul>
                {friends.map((f) => (
                  <li key={f.id}>
                    <Avatar name={f.name} id={f.id} size={32} className="gs-ico gs-av" />
                    <span className="grow"><strong>{f.name}</strong>{f.username && <span className="muted"> @{f.username}</span>}</span>
                    <button type="button" className="btn sm" disabled={sent.includes(f.id)} onClick={() => void toFriend(f.id, f.name)}>{sent.includes(f.id) ? "Sent" : "Send"}</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
