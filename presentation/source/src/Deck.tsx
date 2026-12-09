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
export function Page({ html }: { html: string }) {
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
  return (
    <div ref={box} className="absolute inset-0 overflow-hidden">
      <div
        className="deckpage"
        style={{ position: "absolute", left: "50%", top: "50%", width: 1920, height: 1080, transform: `translate(-50%,-50%) scale(${k})`, visibility: k ? "visible" : "hidden" }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
