import { useEffect, useRef, useState } from "react";
import { GlassCube } from "./c/glasscube";
import { CellCount } from "./c/cellcount";
import { FrostedFolderLookbook } from "./c/folder";
import { Page, QR, SLIDES, TONE } from "./Deck";
import { Sprints, shelf } from "./Shelf";
import { FlatStack } from "./c/flatstack";
import { ScatterList } from "./c/scatterlist";
import { TeamLanyardRail, type LanyardMember } from "./c/lanyard";
import { VoxelQR } from "./c/voxelqr";

/** A guide sheet drawn as a page: a coloured header with the file name, a headline, and the guide's real key points. */
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const doc = (name: string, head: string[], points: string[], hue: string) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='502' height='759' viewBox='0 0 502 759'><rect width='502' height='759' fill='#F4F1EA'/><rect width='502' height='112' fill='${hue}'/>` +
      `<text x='32' y='94' font-family='Consolas,monospace' font-size='28' font-weight='700' fill='#fff'>${esc(name)}</text>` +
      head.map((h, k) => `<text x='32' y='${168 + k * 36}' font-family='Georgia,serif' font-size='31' font-weight='700' fill='#151A18'>${esc(h)}</text>`).join("") +
      `<rect x='32' y='${168 + head.length * 36 - 12}' width='72' height='4' fill='${hue}'/>` +
      points.map((p, k) => `<text x='32' y='${168 + head.length * 36 + 40 + k * 52}' font-family='Segoe UI,Arial,sans-serif' font-size='27' fill='#2A3430'>${esc(p)}</text>`).join("") +
      `</svg>`
  );

const SHEETS = [
  {
    image: doc("TEAM-WORKFLOW.md", ["Nobody but the owner", "changes what students see"], ["1  Branch: code and tests", "2  Try it on the dev database", "3  Open a pull request", "4  Checks: types, tests, build", "5  Owner reviews the preview", "6  Merge to main goes live"], "#B5472A"),
    title: "Team workflow", code: "Guide 01", detail: "How we work together",
  },
  {
    image: doc("SUPABASE-PLAN.md", ["Moving Orbit’s data", "into Supabase"], ["Before: data sat in each", "person’s own browser", "Now: shared tables", "Row-level security on each", "Changes ship as migrations", "77 tables · 62 migrations"], "#8FA39A"),
    title: "Database plan", code: "Guide 02", detail: "Tables and access rules",
  },
  {
    image: doc("PRODUCT.md", ["One campus-life app", "for one university"], ["Students at one campus,", "residents and commuters", "Feed, chats, plans, clubs", "Scoped to your own campus", "Follows, blocks and safety", "Built for quick check-ins"], "#E0623A"),
    title: "Product", code: "Guide 03", detail: "Who Orbit is for",
  },
  {
    image: doc("DESIGN.md", ["Design choices,", "and why"], ["One accent, two themes", "Setup before sign-up", "Undo, not “Are you sure?”", "Accessible by default", "Three font sizes", "Review, fix, review again"], "#5E7D70"),
    title: "Design", code: "Guide 04", detail: "How Orbit looks",
  },
];

const slide = (id: string) => SLIDES.find((s) => s.id === id)!;

/** Mounts its children once the slide change has finished, so a heavy canvas is not built mid-transition. */
function Later({ ms = 520, children }: { ms?: number; children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return ready ? <div className="absolute inset-0" style={{ animation: "fade-in 700ms ease both" }}>{children}</div> : null;
}

const Cover = () => (
  <>
          <div className="absolute inset-0">
            <Later>
              <GlassCube palette="fire" theme="light" wheelZoom={false} />
            </Later>
          </div>
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-10 md:p-16">
            <div className="flex items-start justify-between gap-8">
              <p className="eyebrow hrise">Caldwell University · Senior capstone · Final</p>
              <p className="eyebrow hrise text-right" style={{ animationDelay: ".3s", lineHeight: 1.9, letterSpacing: ".14em" }}>
                Niko Arsenashvili<br />Siddant Adhikari<br />Sumit Yadav<br />Yam Pulami
              </p>
            </div>
            <div className="flex items-end justify-between gap-8">
              <div className="max-w-[560px]">
                <h1 className="serif hrise m-0 text-[clamp(72px,12vw,176px)] leading-[0.9] font-normal tracking-tight" style={{ animationDelay: ".1s" }}>
                  Orbit
                </h1>
                <p className="hrise mt-4 text-[clamp(22px,2.4vw,34px)]" style={{ animationDelay: ".2s", fontFamily: "Fraunces, Georgia, serif" }}>
                  <span className="shimmer">Your campus, a little closer.</span>
                </p>
              </div>
              <div className="hrise pointer-events-auto flex flex-col items-center gap-2 rounded-2xl p-4" style={{ animationDelay: ".3s", background: "#F1F2EE" }}>
                <img src={QR} alt="QR code linking to www.orbitcampus.org" className="h-[clamp(110px,16vh,180px)] w-auto" />
                <p className="eyebrow" style={{ letterSpacing: ".08em" }}>orbitcampus.org</p>
              </div>
            </div>
          </div>
          </>
);

const DECISIONS = [
  { title: "Parent–child chore app → Orbit", note: "Week 2 · We needed a problem we live with, deep enough for a capstone" },
  { title: "Native mobile → web app", note: "Week 6 · One codebase for every phone and laptop, no app store" },
  { title: "Scope reopened for notifications", note: "Week 8 · The professor’s top request at the midterm" },
  { title: "Two codebases → one", note: "Week 9 · The rebuild had more; reports had drifted from the code" },
  { title: "Caldwell only → any campus", note: "Week 9 · Database rules made walling off each campus cheap" },
  { title: "Machine learning → plain ranking rules", note: "Weeks 9–11 · No data to learn from yet; rules are explainable" },
  { title: "Alumni page → search and profiles", note: "Week 13 · Asks less of graduates, leaves less to maintain" },
];

/** The decisions slide: the calls spread from the middle straight into the ordered list, and stop. */
function Decisions() {
  return (
    <div className="scatter-deck absolute inset-0" style={{ color: "#EEF1EE" }}>
      <ScatterList items={DECISIONS} still toggle={false}>
        <div className="pointer-events-none absolute top-[3.5vh] left-[2vw] z-10">
          <p className="eyebrow" style={{ color: "#FF7A45", fontSize: "clamp(12px,1.25vw,24px)" }}>04 — Process · management decisions</p>
          <h2 className="serif mt-3 font-normal leading-none" style={{ fontSize: "clamp(32px,3.75vw,72px)" }}>The calls that shaped Orbit</h2>
        </div>
      </ScatterList>
      <div className="layers-foot scatter-foot" aria-hidden>
        <span>ORBIT · FINAL</span>
        <span className="layers-dots"><i /><i /><i /><i className="on" /><i /></span>
        <span>16</span>
      </div>
    </div>
  );
}

const Glow = () => (
  <>
          <div className="absolute inset-0">
            <CellCount
              value="646"
              label="Automated tests"
              caption="up from 130 at the midterm, all passing"
              colors={["#FF7A45", "#8FA39A", "#B5472A", "#F2B38F", "#5E7D70", "#E0623A", "#C9D3CD", "#FFD1B8"]}
              digitColors={["#B5472A", "#FF7A45", "#5E7D70", "#E0623A"]}
              separatorColor="#B5472A"
              textColor="#151A18"
              background="#F1F2EE"
              membrane="#DDE0DA"
              rim="#CBD2CC"
              font="Fraunces, Georgia, serif"
              style={{ minHeight: 0 }}
              loop={false}
              generations={9}
              speed={2}
            />
          </div>
          <div className="pointer-events-none absolute top-0 left-0 p-10 md:p-16">
            <p className="eyebrow" style={{ color: "#B5472A" }}>01 — Intro · since the midterm</p>
            <h2 className="serif mt-4 max-w-[640px] text-balance text-[clamp(32px,4vw,56px)] leading-[1.05] font-normal">Seven weeks later, a much bigger Orbit</h2>
          </div>
          <div className="absolute right-10 bottom-8 flex max-w-[720px] flex-wrap justify-end gap-2 md:right-16" style={{ color: "#151A18" }}>
            {["77 tables", "Any campus", "Chats", "Meet up", "Campus map", "Marketplace", "Ask Orbit", "Alumni"].map((t) => (
              <span key={t} className="pill">{t}</span>
            ))}
          </div>
          </>
);

const Docs = () => (
  <>
          <div className="absolute inset-x-0 top-[120px] bottom-0">
            <FrostedFolderLookbook
              title="ORBIT"
              subtitle="Documentation"
              line="Written down, in the repo"
              footer="20 guides"
              wordmark="Orbit"
              sheets={SHEETS}
              tint="#F08A4B"
              background="#101311"
              paper="#F4F1EA"
              openLabel="Open the folder"
              closeLabel="Close the folder"
              height="100%"
            />
          </div>
          <div className="pointer-events-none absolute top-0 left-0 p-10 md:p-16">
            <p className="eyebrow" style={{ color: "#FF7A45" }}>04 — Process · documentation</p>
            <h2 className="serif mt-3 whitespace-nowrap text-[clamp(32px,3.75vw,64px)] leading-none font-normal" style={{ color: "#EEF1EE" }}>Written down, in the repo</h2>
          </div>
          <div className="pointer-events-none absolute top-0 right-0 hidden p-10 lg:block md:p-16">
            <span className="pill" style={{ color: "#A5AEAA" }}>20 guides · 14 weekly reports</span>
          </div>
          </>
);

/** The closing slide: the tree turns for a few seconds, then becomes a flat code the room can scan, and stays that way. */
function Finale() {
  const [view, setView] = useState<"tree" | "code">("tree");
  useEffect(() => {
    const t = setTimeout(() => setView("code"), 5000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="absolute inset-0 grid grid-cols-1 items-center md:grid-cols-[0.8fr_1.2fr]" style={{ color: "#151A18" }}>
      <div className="pointer-events-none px-10 md:pl-16">
        <p className="eyebrow hrise" style={{ color: "#B5472A" }}>Thank you</p>
        <h1 className="serif hrise m-0 mt-4 text-[clamp(56px,8vw,128px)] leading-[0.95] font-normal tracking-tight" style={{ animationDelay: ".1s" }}>Questions?</h1>
        <p className="hrise mt-6 text-[clamp(22px,2.4vw,34px)]" style={{ animationDelay: ".2s", color: "#B5472A", fontFamily: "Fraunces, Georgia, serif" }}><span className="shimmer">Scan to try Orbit</span></p>
        <p className="eyebrow hrise mt-3" style={{ animationDelay: ".25s", letterSpacing: ".08em" }}>orbitcampus.org</p>
        <p className="eyebrow hrise mt-12" style={{ animationDelay: ".3s", letterSpacing: ".08em" }}>Niko · Siddant · Sumit · Yam</p>
      </div>
      <div className="h-[88vh] min-h-0">
        <VoxelQR
          value="https://www.orbitcampus.org"
          view={view}
          hands_off
          showInput={false}
          background="#F6F6F6"
          blossomDeep="#852E14"
          blossom="#B5472A"
          blossomLight="#D35A30"
          grass="#3E5A50"
          grassLight="#4E6D60"
          moss="#735725"
          accent="#B5472A"
          style={{ minHeight: 0 }}
        />
      </div>
    </div>
  );
}

/** A round initial in the deck's colours, until real portraits are dropped in (put a photo URL in `image` instead). */
const initial = (letter: string, bg: string) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><rect width='200' height='200' fill='${bg}'/><text x='100' y='134' text-anchor='middle' font-family='Georgia,serif' font-size='104' fill='#151A18'>${letter}</text></svg>`);

const TEAM: LanyardMember[] = [
  { id: "niko", name: "Niko Arsenashvili", role: "Developer", team: "The engine", tone: 1, image: initial("N", "#FF7A45"), bio: "Backend and features: onboarding, search, clubs and chat, marketplace.", tags: ["Backend", "Features"], qr: "https://www.orbitcampus.org/app/people/b44d0777-9562-4291-b975-9d7576da964f" },
  { id: "siddant", name: "Siddant Adhikari", role: "Project Manager", team: "Intro · process", tone: 2, image: initial("S", "#8FA39A"), bio: "Planning, documentation, testing, Terms and Privacy.", tags: ["Planning", "Testing", "Docs"], qr: "https://www.orbitcampus.org/app/people/72eb6391-76ca-4f23-a799-bbad64e0d3bb" },
  { id: "sumit", name: "Sumit Yadav", role: "UI/UX design", team: "Design · lessons", tone: 3, image: initial("S", "#E3E6DF"), bio: "Design and frontend interactions.", tags: ["UI/UX", "Frontend"], qr: "https://www.orbitcampus.org/app/people/af33a834-90ef-4026-a471-a6a0bd23889e" },
  { id: "yam", name: "Yam Pulami", role: "Lead developer", team: "Live demo", tone: 4, image: initial("Y", "#E3E6DF"), bio: "Frontend, visuals and design consistency; owns the repo.", tags: ["Frontend", "Visuals", "Repo owner"], qr: "https://www.orbitcampus.org/app/people/e0d60ac6-3386-4411-9526-6d7d2b725acf" },
];

function Crew() {
  const [vh, setVh] = useState(() => window.innerHeight);
  useEffect(() => {
    const on = () => setVh(window.innerHeight);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  // a badge hangs about 2.65 times its width; leave room for the title, the caption and the footer
  const maxW = Math.max(110, Math.min(240, (vh - 290) / 2.65));
  return (
    <div className="absolute inset-0" style={{ color: "#151A18" }}>
      <div className="pointer-events-none absolute top-0 left-0 p-10 md:p-16">
        <p className="eyebrow hrise" style={{ color: "#B5472A" }}>01 — Intro</p>
        <h2 className="serif hrise mt-3 text-[clamp(32px,4vw,64px)] leading-none font-normal" style={{ animationDelay: ".1s" }}>The crew</h2>
      </div>
      <div className="absolute inset-x-0 top-[130px] bottom-[44px] flex items-center">
        <TeamLanyardRail items={TEAM} maxWidth={maxW} caption="Hover along the rail to meet us. Click a badge to flip it." className="bg-transparent" />
      </div>
      <div className="crew-foot" aria-hidden>
        <span>ORBIT · FINAL</span>
        <span className="crew-dots"><i className="on" /><i /><i /><i /><i /></span>
        <span>2</span>
      </div>
    </div>
  );
}

type Item = { id: string; bg: string; notes: string; view: () => React.ReactNode; opens?: string };

const SPECIAL: Record<string, Pick<Item, "bg" | "view" | "opens">> = {
  cover: { bg: "#c9c9cc", view: () => <Cover /> },
  qa: { bg: "#F6F6F6", view: () => <Finale /> },
  crew: { bg: "#F1F2EE", view: () => <Crew /> },
  glowup: { bg: "#F1F2EE", view: () => <Glow /> },
  stack: { bg: "#F1F2EE", view: () => <FlatStack /> },
  sprints: { bg: "#101311", view: () => <Sprints /> },
  docs: { bg: "#101311", view: () => <Docs />, opens: ".ffl-hint" },
  decisions: { bg: "#101311", view: () => <Decisions /> },
};

const ITEMS: Item[] = SLIDES.map((s) => ({
  id: s.id,
  notes: s.notes,
  ...(SPECIAL[s.id] ?? { bg: TONE[s.tone] ?? TONE[""], view: () => <Page html={slide(s.id).html} tone={s.tone} /> }),
}));

/** Wall calibration: a round circle, a square and a grid. If the projection stretches the picture, [ and ] narrow it until these look right. */
function Calibrate({ k }: { k: number }) {
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-[3vh]" style={{ background: "#101311", color: "#EEF1EE", backgroundImage: "linear-gradient(#2D3431 1px, transparent 1px), linear-gradient(90deg, #2D3431 1px, transparent 1px)", backgroundSize: "10vh 10vh", backgroundPosition: "center" }}>
      <div className="flex items-center gap-[6vh]">
        <div style={{ width: "34vh", height: "34vh", borderRadius: "50%", border: "0.6vh solid #FF7A45" }} />
        <div style={{ width: "34vh", height: "34vh", border: "0.6vh solid #8FA39A" }} />
      </div>
      <p className="eyebrow" style={{ fontSize: "2vh", color: "#EEF1EE", background: "#101311", padding: "0.8vh 1.6vh" }}>Circle round, square square? [ ] narrower / wider · shift for bigger steps · \ reset · C close · width {Math.round(k * 100)}%</p>
    </div>
  );
}

const fromHash = () => Math.max(0, Math.min(ITEMS.length - 1, (parseInt(location.hash.replace("#s", ""), 10) || 1) - 1));

export default function App() {
  const [cur, setCur] = useState(fromHash);
  const [notes, setNotes] = useState(false);
  // If the projector stretches the picture sideways, the deck is drawn narrower and the stretch puts it right.
  const [squeeze, setSqueeze] = useState(() => {
    const v = parseFloat(localStorage.getItem("orbit-squeeze") || "1");
    return v >= 0.3 && v <= 1 ? v : 1;
  });
  const [calibrate, setCalibrate] = useState(false);
  useEffect(() => { try { localStorage.setItem("orbit-squeeze", String(squeeze)); } catch {} }, [squeeze]);
  const nudge = (d: number) => setSqueeze((v) => Math.max(0.3, Math.min(1, Math.round((v + d) * 100) / 100)));
  const item = ITEMS[cur];

  const go = (n: number) => setCur(Math.max(0, Math.min(ITEMS.length - 1, n)));
  /** Forward or back one step: on the semester slide that is one book, elsewhere one slide. */
  const move = (d: 1 | -1) => { if (item.id === "sprints" && shelf.step(d)) return; if (d < 0 && ITEMS[cur - 1]?.id === "sprints") shelf.fromEnd = true; go(cur + d); };

  useEffect(() => {
    try {
      history.replaceState(null, "", "#s" + (cur + 1));
    } catch {}
    if (!item.opens) return;
    const t = setTimeout(() => (document.querySelector(item.opens!) as HTMLElement | null)?.click(), 1400);
    return () => clearTimeout(t);
  }, [cur]);

  const [full, setFull] = useState(false);
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => {});
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(k)) move(1);
      else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(k)) move(-1);
      else if (k === "Home") go(0);
      else if (k === "End") go(ITEMS.length - 1);
      else if (k === "[") nudge(-0.01);
      else if (k === "]") nudge(0.01);
      else if (k === "{") nudge(-0.05);
      else if (k === "}") nudge(0.05);
      else if (k === "\\") setSqueeze(1);
      else if (k === "c" || k === "C") setCalibrate((v) => !v);
      else if (k === "n" || k === "N") setNotes((v) => !v);
      else if (k === "f" || k === "F") toggleFull();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    // capture, so the cube and the folder never swallow the clicker's keys
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [cur]);

  return (
    <main className="fixed inset-0 overflow-hidden" style={{ background: item.bg }}>
      <div className="absolute inset-0" style={squeeze < 1 ? { transform: `scaleX(${squeeze})`, transformOrigin: "50% 50%" } : undefined}>
        <div key={item.id} className="slide-in absolute inset-0">
          {item.view()}
        </div>
        {calibrate && <Calibrate k={squeeze} />}
      </div>
      <nav className="controls" aria-label="Slide controls" onMouseDown={(e) => e.preventDefault()}>
        <button onClick={() => move(-1)} aria-label="Previous slide">‹</button>
        <span>{cur + 1} / {ITEMS.length}</span>
        <button onClick={() => move(1)} aria-label="Next slide">›</button>
        <button onClick={() => setNotes((v) => !v)} aria-pressed={notes}>Notes</button>
        {calibrate && (
          <>
            <button onClick={() => nudge(-0.02)} aria-label="Narrower">−</button>
            <span>{Math.round(squeeze * 100)}%</span>
            <button onClick={() => nudge(0.02)} aria-label="Wider">+</button>
            <button onClick={() => setSqueeze(1)}>Reset</button>
          </>
        )}
        <button onClick={() => setCalibrate((v) => !v)} aria-pressed={calibrate}>Resize</button>
        <button onClick={toggleFull} aria-pressed={full}>{full ? "Exit full screen" : "Full screen"}</button>
      </nav>
      {notes && <aside className="notes">{item.notes}</aside>}
    </main>
  );
}
