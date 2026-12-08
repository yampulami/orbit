/** Finds the web addresses in a message, so they can be tapped. Only http and https count: nothing else is ever turned into a link. */
export type LinkPart = { text: string } | { url: string };

export function splitLinks(text: string): LinkPart[] {
  const parts: LinkPart[] = [];
  let from = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<>"]+/gi)) {
    let url = m[0];
    // the full stop or bracket after an address belongs to the sentence, not to the address
    while (/[.,!?:;'’”)\]]$/.test(url) && !(url.endsWith(")") && url.includes("("))) url = url.slice(0, -1);
    if (url.length <= url.indexOf("//") + 2) continue; // "https://" on its own
    if (m.index > from) parts.push({ text: text.slice(from, m.index) });
    parts.push({ url });
    from = m.index + url.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}

/** The path inside the app when an address points at this site (an invite link), so it opens here instead of in a new tab. */
export function ownPath(url: string, origin: string): string | null {
  try {
    const u = new URL(url);
    return u.origin === origin ? u.pathname + u.search + u.hash : null;
  } catch { return null; }
}
