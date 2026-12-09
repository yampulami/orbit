import { useEffect, useState } from "react";
import { GlassCube } from "./c/glasscube";
import { CellCount } from "./c/cellcount";
import { FrostedFolderLookbook } from "./c/folder";
import { OrbitCore } from "./c/syntra";
import { Page, QR, SLIDES, TONE } from "./Deck";
import { Sprints } from "./Shelf";
import { VoxelQR } from "./c/voxelqr";

const doc = (name: string, lines: string[], hue: string) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='502' height='759' viewBox='0 0 502 759'><rect width='502' height='759' fill='#F4F1EA'/><rect width='502' height='120' fill='${hue}'/><text x='36' y='72' font-family='Consolas,monospace' font-size='30' font-weight='700' fill='#fff'>${name}</text>${lines
      .map(
        (l, i) =>
          `<rect x='36' y='${176 + i * 54}' width='${l}%' height='14' rx='7' fill='#D6D2C7'/>`.replace("width='" + l + "%'", `width='${(430 * +l) / 100}'`)
      )
      .join("")}<rect x='36' y='620' width='160' height='14' rx='7' fill='${hue}'/></svg>`
  );

const SHEETS = [
  { image: doc("TEAM-WORKFLOW", ["90", "74", "82", "60", "88", "46"], "#B5472A"), title: "Team workflow", code: "Guide 01", detail: "How we work together" },
  { image: doc("SUPABASE-PLAN", ["84", "92", "58", "76", "70", "50"], "#8FA39A"), title: "Database plan", code: "Guide 02", detail: "Tables and access rules" },
  { image: doc("PRODUCT", ["78", "88", "66", "90", "54", "72"], "#E0623A"), title: "Product", code: "Guide 03", detail: "Who Orbit is for" },
  { image: doc("DESIGN", ["92", "62", "80", "70", "86", "48"], "#5E7D70"), title: "Design", code: "Guide 04", detail: "How Orbit looks" },
];


const slide = (id: string) => SLIDES.find((s) => s.id === id)!;

const Cover = () => (
  <>
          <div className="absolute inset-0">
            <GlassCube palette="fire" theme="light" wheelZoom={false} />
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
                <p className="serif hrise mt-4 text-[clamp(22px,2.4vw,34px)] italic" style={{ animationDelay: ".2s", color: "#B5472A" }}>
                  Your campus, a little closer.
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

const Glow = () => (
  <>
          <div className="absolute inset-0">
            <CellCount
              value="620"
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
            {["73 tables", "Any campus", "Chats", "Find a time", "Campus map", "Marketplace", "Ask Orbit", "Alumni"].map((t) => (
              <span key={t} className="pill">{t}</span>
            ))}
          </div>
          </>
);

const Docs = () => (
  <>
          <div className="absolute inset-x-0 top-[200px] bottom-0">
            <FrostedFolderLookbook
              title="ORBIT"
              subtitle="Documentation"
              line="Written down, in the repo"
              footer="20 guides"
              wordmark="Orbit"
              sheets={SHEETS}
              tint="#7FB5A6"
              background="#101311"
              paper="#F4F1EA"
              openLabel="Open the folder"
              closeLabel="Close the folder"
              height="100%"
            />
          </div>
          <div className="pointer-events-none absolute top-0 left-0 p-10 md:p-16">
            <p className="eyebrow" style={{ color: "#FF7A45" }}>04 — Process · documentation</p>
            <h2 className="serif mt-4 max-w-[560px] text-[clamp(32px,4vw,56px)] leading-[1.05] font-normal" style={{ color: "#EEF1EE" }}>Written down, in the repo</h2>
            <span className="pill mt-5" style={{ color: "#A5AEAA" }}>20 guides · 14 weekly reports</span>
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
        <p className="serif hrise mt-6 text-[clamp(22px,2.4vw,34px)] italic" style={{ animationDelay: ".2s", color: "#B5472A" }}>Scan to try Orbit</p>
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

type Item = { id: string; bg: string; notes: string; view: () => React.ReactNode; opens?: string };

const SPECIAL: Record<string, Pick<Item, "bg" | "view" | "opens">> = {
  cover: { bg: "#c9c9cc", view: () => <Cover /> },
  qa: { bg: "#F6F6F6", view: () => <Finale /> },
  glowup: { bg: "#F1F2EE", view: () => <Glow /> },
  sprints: { bg: "#101311", view: () => <Sprints /> },
  docs: { bg: "#101311", view: () => <Docs />, opens: ".ffl-hint" },
};

const ITEMS: Item[] = SLIDES.flatMap((s) => {
  const base: Item = { id: s.id, notes: s.notes, ...(SPECIAL[s.id] ?? { bg: TONE[s.tone] ?? TONE[""], view: () => <Page html={slide(s.id).html} tone={s.tone} /> }) };
  if (s.id !== "architecture") return [base];
  return [
    base,
    {
      id: "layers",
      bg: "#f8f7f3",
      notes: "PRESENTER: [Niko] · 0:20. The same system seen as layers. Campus data sits at the bottom, student profiles above it, then the campus walls: database rules that keep every school apart. Features are built on top of those rules, and the app students open is the last layer.",
      view: () => (
        <div className="lite absolute inset-0 overflow-auto">
          <OrbitCore />
        </div>
      ),
      opens: "button[aria-label^='Show how']",
    },
  ];
});

const fromHash = () => Math.max(0, Math.min(ITEMS.length - 1, (parseInt(location.hash.replace("#s", ""), 10) || 1) - 1));

export default function App() {
  const [cur, setCur] = useState(fromHash);
  const [notes, setNotes] = useState(false);
  const item = ITEMS[cur];

  const go = (n: number) => setCur(Math.max(0, Math.min(ITEMS.length - 1, n)));

  useEffect(() => {
    try {
      history.replaceState(null, "", "#s" + (cur + 1));
    } catch {}
    if (!item.opens) return;
    const t = setTimeout(() => (document.querySelector(item.opens!) as HTMLElement | null)?.click(), 1400);
    return () => clearTimeout(t);
  }, [cur]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(k)) go(cur + 1);
      else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(k)) go(cur - 1);
      else if (k === "Home") go(0);
      else if (k === "End") go(ITEMS.length - 1);
      else if (k === "n" || k === "N") setNotes((v) => !v);
      else if (k === "f" || k === "F") (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => {});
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
      <div key={item.id} className="slide-in absolute inset-0">
        {item.view()}
      </div>
      <nav className="controls" aria-label="Slide controls">
        <button onClick={() => go(cur - 1)} aria-label="Previous slide">‹</button>
        <span>{cur + 1} / {ITEMS.length}</span>
        <button onClick={() => go(cur + 1)} aria-label="Next slide">›</button>
        <button onClick={() => setNotes((v) => !v)} aria-pressed={notes}>Notes</button>
      </nav>
      {notes && <aside className="notes">{item.notes}</aside>}
    </main>
  );
}
