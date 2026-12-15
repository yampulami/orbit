import { useEffect, useRef, useState } from "react";
import { Bookshelf, type BookshelfBook } from "./c/bookshelf";

// [week label, spine title, cover lines, facts] — from the team's weekly report
const WEEKS: [string, string, string[], string[]][] = [
  ["Week 1", "First idea", ["First idea"], ["A parent and child", "chore app", "Roles divided"]],
  ["Week 2", "Meet Orbit", ["Meet Orbit"], ["Pivoted to Orbit", "Home screen and tabs", "Onboarding planned"]],
  ["Week 3", "First screens", ["First", "screens"], ["Sign up and log in", "Profile photo step", "Supabase connected"]],
  ["Week 4", "Post flow", ["Post flow"], ["Posts, events", "and listings", "Tagged as you write"]],
  ["Week 5", "Shared feed", ["Shared", "feed"], ["One student's post", "reaches another", "Dark and light mode"]],
  ["Week 6", "Go web", ["Go web"], ["Native mobile dropped", "First web app Oct 19", "Try-the-demo mode"]],
  ["Week 7", "Polish", ["Polish"], ["Clubs and marketplace", "130 tests passing", "Midterm practice"]],
  ["Week 8", "Midterm", ["Midterm"], ["Presented Oct 27", "Tech praised", "Fix: demo, content,", "notifications"]],
  ["Week 9", "One codebase", ["One", "codebase"], ["Rebuilt on Vite", "and Supabase", "Direct messages", "Any university"]],
  ["Week 10", "Marketplace", ["Market-", "place"], ["Its own page", "Calmer setup", "Omega begins"]],
  ["Week 11", "Security", ["Security"], ["Rate limits", "Omega onboarding", "561 tests"]],
  ["Week 12", "Email alerts", ["Email", "alerts"], ["What you missed", "Event reminders", "Club management"]],
  ["Week 13", "Alumni", ["Alumni"], ["Keep your account", "Verified graduates", "Google Calendar", "import"]],
  ["Week 14", "Finishing", ["Finishing"], ["House chat", "Calendar fixes", "620 tests", "Final slides"]],
  ["Dec 14", "Final", ["Final"], ["Werner Lecture Hall", "You are here"]],
];

// one colour per sprint, so the four groups read on the shelf
const SPRINTS = [
  { name: "Find the idea", weeks: "1–4", last: 4, color: "#5E7D70" },
  { name: "Web and midterm", weeks: "5–8", last: 8, color: "#B5472A" },
  { name: "Rebuild and security", weeks: "9–11", last: 11, color: "#4A5568" },
  { name: "Alumni and final", weeks: "12–14", last: 14, color: "#8A6A2F" },
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

const coverArt = (week: string, title: string[], facts: string[], hue: string) => {
  const text = (s: string, y: number, size: number, extra = "") =>
    `<text x='38' y='${y}' font-size='${size}' fill='#fff' ${extra}>${esc(s)}</text>`;
  return (
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' width='408' height='600' viewBox='0 0 408 600'><rect width='408' height='600' fill='${hue}'/>` +
        text(week.toUpperCase(), 66, 24, "font-family='Consolas,monospace' letter-spacing='4' opacity='.8'") +
        title.map((t, i) => text(t, 150 + i * 70, 66, "font-family='Georgia,serif'")).join("") +
        `<rect x='38' y='290' width='90' height='3' fill='#fff' opacity='.6'/>` +
        facts.map((f, i) => text(f, 354 + i * 46, 31, "font-family='Segoe UI,Arial,sans-serif'")).join("") +
        `</svg>`
    )
  );
};

// one book per sprint: [weeks, spine title, cover lines, facts]
const SPRINT_BOOKS: [string, string, string[], string[]][] = [
  ["Weeks 1–4", "Find the idea", ["Find the", "idea"], ["Pivoted to Orbit", "Roles divided", "Sign up and log in", "First posts"]],
  ["Weeks 5–8", "Web and midterm", ["Web and", "midterm"], ["Shared feed", "Mobile to web", "130 tests passing", "Midterm: three fixes"]],
  ["Weeks 9–11", "Rebuild and security", ["Rebuild,", "security"], ["Vite and Supabase", "Direct messages", "Marketplace page", "Rate limits"]],
  ["Weeks 12–14", "Alumni and final", ["Alumni,", "final"], ["Email alerts", "Alumni", "Calendar import", "620 tests"]],
];

const BOOKS: BookshelfBook[] = SPRINT_BOOKS.map(([weeks, title, lines, facts], i) => {
  const color = SPRINTS[i].color;
  return { id: weeks, title, author: weeks, color, textColor: "#FFFFFF", thickness: 44, coverImage: coverArt(weeks, lines, facts, color) };
});

/** How the clicker moves through the shelf: the slide asks this first, and only moves on when the shelf has no book left in that direction. */
export const shelf = { step: (_dir: 1 | -1): boolean => false, /** Set when arriving from the slide after, so the shelf starts on its last book. */ fromEnd: false };

/** The sprints slide: one book per sprint, on a 1920×1080 stage scaled to the window. */
export function Sprints() {
  const fit = () => Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  const [k, setK] = useState(fit);
  const [open, setOpen] = useState<string | null>(() => { const end = shelf.fromEnd; shelf.fromEnd = false; return end ? BOOKS[BOOKS.length - 1].id : null; });

  const openRef = useRef<string | null>(null);
  openRef.current = open;
  useEffect(() => {
    // Next opens the next book, back opens the one before; at either end the slide itself moves.
    shelf.step = (dir) => {
      const ids = BOOKS.map((b) => b.id);
      const at = openRef.current ? ids.indexOf(openRef.current) : -1;
      const to = at + dir;
      if (to < 0 || to >= ids.length) return false;
      setOpen(ids[to]);
      return true;
    };
    return () => { shelf.step = () => false; };
  }, []);

  useEffect(() => {
    const resize = () => setK(fit());
    window.addEventListener("resize", resize);
    const t = setTimeout(() => setOpen((v) => v ?? BOOKS[0].id), 900);
    return () => {
      window.removeEventListener("resize", resize);
      clearTimeout(t);
    };
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden">
      <div className="shelf absolute top-1/2 left-1/2" style={{ width: 1920, height: 1080, transform: `translate(-50%,-50%) scale(${k})`, color: "#EEF1EE" }}>
        {/* words on the left, books on the right */}
        <div className="absolute top-1/2 left-[120px] w-[760px] -translate-y-1/2">
          <p className="eyebrow" style={{ color: "#FF7A45", fontSize: 24 }}>04 — Process · the semester</p>
          <h2 className="serif mt-6 text-[88px] leading-[1.05] font-normal">Four sprints,<br />fourteen weeks</h2>
          <p className="mt-8 text-[30px] leading-[1.4]" style={{ color: "#A5AEAA" }}>
            Each sprint had its own goal, and every week went into the weekly report.
          </p>
          <div className="mt-12 flex flex-col gap-5 text-[28px]">
            {SPRINTS.map((s) => (
              <span key={s.name} className="flex items-center gap-4 whitespace-nowrap">
                <i className="h-5 w-5 rounded-sm" style={{ background: s.color }} />
                Weeks {s.weeks} · {s.name}
              </span>
            ))}
          </div>
        </div>
        <div className="absolute top-[222px] left-[880px] w-[520px]" style={{ transform: "scale(2)", transformOrigin: "0 0" }}>
          <Bookshelf books={BOOKS} value={open} onValueChange={setOpen} height={300} sound={false} />
        </div>
      </div>
    </div>
  );
}
