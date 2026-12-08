import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { emojiUrls, hasEmoji, splitEmoji } from "../lib/emojiImages";
import { chunk, groupPieces, hasMedia, splitMedia } from "../lib/media";
import MediaImage from "./MediaImage";
import { ownPath, splitLinks } from "../lib/links";

/** One emoji as a picture. If a picture cannot be loaded (offline, or one this set does not have), it tries the other file names, then the device's own emoji. */
export function Emoji({ e }: { e: string }) {
  const urls = emojiUrls(e);
  const [n, setN] = useState(0);
  if (n >= urls.length) return <span className="emoji-native">{e}</span>;
  return <img className="emoji-img" src={urls[n]} alt={e} draggable={false} decoding="async" onError={() => setN((i) => i + 1)} />;
}

/** Text with its emoji drawn as pictures, so they look the same on every device. Use it wherever people's words are shown.
 *  `links` makes web addresses tappable (chat messages); leave it off where the words already sit inside a link or a button. */
export default function RichText({ text, links }: { text: string; links?: boolean }): ReactNode {
  // A picture is written into the text on its own line; show it as a picture and the rest as words.
  // Pictures that sit together (up to four) show as one grid; a single picture stays large.
  if (text && hasMedia(text)) return <>{groupPieces(splitMedia(text)).map((g, i) => ("imgs" in g
    ? chunk(g.imgs).map((c, k) => (c.length === 1 ? <MediaImage key={`${i}-${k}`} path={c[0]} /> : <div key={`${i}-${k}`} className="media-grid" data-n={c.length}>{c.map((path) => <MediaImage key={path} path={path} group={c} />)}</div>))
    : <RichText key={i} text={g.text} links={links} />))}</>;
  const parts = links && text ? splitLinks(text) : [];
  if (parts.some((p) => "url" in p)) return <>{parts.map((p, i) => {
    if (!("url" in p)) return <RichText key={i} text={p.text} />;
    const here = ownPath(p.url, window.location.origin);
    return here
      ? <Link key={i} className="msg-link" to={here}>{p.url}</Link>
      : <a key={i} className="msg-link" href={p.url} target="_blank" rel="noopener noreferrer nofollow">{p.url}</a>;
  })}</>;
  if (!text || !hasEmoji(text)) return <>{text}</>;
  return <>{splitEmoji(text).map((p, i) => ("text" in p ? <span key={i}>{p.text}</span> : <Emoji key={i} e={p.emoji} />))}</>;
}
