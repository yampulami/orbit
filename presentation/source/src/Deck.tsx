import { createElement, useCallback, useEffect, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server.browser";
import { Book, Check, Clock, Code, Globe, GraduationCap, House, Key, Lock, MessageCircle, Star, Users } from "lucide-react";
import data from "./slides.json";

const ICONS: Record<string, any> = { Book, Check, Clock, Code, Globe, GraduationCap, Home: House, Key, Lock, Chat: MessageCircle, Star, Users };

export const QR: string = data.qr;

export const SLIDES = data.slides.map((s, i) => ({
  ...s,
  html: s.html
    .replaceAll("__QR__", data.qr)
    .replace(/<p class="ft pg"><\/p>/g, `<p class="ft">${i + (i > data.slides.findIndex((d) => d.id === "architecture") ? 2 : 1)}</p>`)
    .replace(/<x-icon name="(\w+)" style="([^"]*)">\s*<\/x-icon>/g, (_m, name, style) => {
      const svg = renderToStaticMarkup(createElement(ICONS[name] ?? Star, { size: "100%", strokeWidth: 1.8 }));
      return `<span style="display:inline-block;flex:none;${style}">${svg}</span>`;
    }),
}));

export const TONE: Record<string, string> = { dark: "#101311", hot: "#E0623A", "": "#F1F2EE" };

/** One of the original 1920×1080 slides, scaled to fit the window. */
export function Page({ html, tone }: { html: string; tone?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0);
  const fit = useCallback(() => {
    const el = box.current;
    if (el) setK(Math.min(el.clientWidth / 1920, el.clientHeight / 1080));
  }, []);
  useEffect(() => {
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, [fit]);
  // Arrows draw themselves and big numbers count up once the slide has arrived.
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    root.querySelectorAll('svg[style*="overflow:visible"] line').forEach((l) => l.setAttribute("pathLength", "1"));
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const counters = [...root.querySelectorAll<HTMLElement>(".big")].flatMap((el) => {
      const m = (el.textContent ?? "").match(/^(\D*)([\d,]+)(.*)$/s);
      if (!m) return [];
      const to = parseInt(m[2].replace(/,/g, ""), 10);
      if (!Number.isFinite(to) || to < 2) return [];
      return [{ el, pre: m[1], post: m[3], to, commas: m[2].includes(","), full: el.textContent ?? "" }];
    });
    if (!counters.length) return;
    const t0 = performance.now() + 350, span = 1300;
    const say = (c: (typeof counters)[number], n: number) => (c.el.textContent = c.pre + (c.commas ? n.toLocaleString("en-US") : String(n)) + c.post);
    counters.forEach((c) => say(c, 0));
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / span));
      const e = 1 - Math.pow(1 - p, 3);
      counters.forEach((c) => (p >= 1 ? (c.el.textContent = c.full) : say(c, Math.round(c.to * e))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); counters.forEach((c) => (c.el.textContent = c.full)); };
  }, [html]);
  return (
    <div ref={box} className="absolute inset-0 overflow-hidden">
      <div
        className="deckpage"
        data-tone={tone}
        style={{ position: "absolute", left: "50%", top: "50%", width: 1920, height: 1080, transform: `translate(-50%,-50%) scale(${k})`, visibility: k ? "visible" : "hidden" }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
