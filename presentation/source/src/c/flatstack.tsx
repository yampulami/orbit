import { useEffect, useState } from "react";

/** The tech stack as five flat plates. They arrive stacked, then pull apart to show what each one is; a click closes or opens them. */

// top to bottom: [layer, what it is built with, what that gives us]
const LAYERS: [string, string, string][] = [
  ["Live", "Vercel · orbitcampus.org", "Code on GitHub; Actions and Vitest check every pull request and preview"],
  ["Frontend", "Vite 6 · React 19 · TypeScript", "React Router 7, Framer Motion, Three.js, Leaflet map"],
  ["Server code", "8 Supabase Edge Functions · Deno", "Only for secret keys: Resend email; Groq, Cerebras, OpenRouter AI"],
  ["Rules", "Row-level security, in SQL", "Every row checked; each campus walled off from the others"],
  ["Database", "Supabase · PostgreSQL", "Sign-in, file storage and live updates, no server of our own"],
];

const CX = 520, HW = 270, HH = 92, DEPTH = 9;

/** A rounded diamond: a flat square seen at an angle. */
const plate = (dy = 0) => {
  const pts: [number, number][] = [[CX, -HH + dy], [CX + HW, dy], [CX, HH + dy], [CX - HW, dy]];
  const near = (a: [number, number], b: [number, number]) => `${a[0] + (b[0] - a[0]) * 0.09} ${a[1] + (b[1] - a[1]) * 0.09}`;
  return pts.map((p, i) => `${i ? "L" : "M"}${near(p, pts[(i + 3) % 4])}Q${p[0]} ${p[1]} ${near(p, pts[(i + 1) % 4])}`).join("") + "Z";
};

export function FlatStack() {
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState<number | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setOpen(true), 900);
    return () => clearTimeout(t);
  }, []);
  const at = (i: number) => (open ? 392 + i * 118 : 600 + i * 24);

  return (
    <svg className="flatstack absolute inset-0 h-full w-full" viewBox="0 0 1920 1080" onClick={() => setOpen((v) => !v)}>
      <text x="128" y="132" className="fs-eyebrow">03 — ENGINE · TECH STACK</text>
      <text x="128" y="214" className="fs-title">The stack, layer by layer</text>
      {/* drawn from the bottom up, so each plate sits on the one under it */}
      {LAYERS.map((_, k) => LAYERS.length - 1 - k).map((i) => {
        const [name, tools, note] = LAYERS[i];
        const state = hot === i ? " hot" : name === "Rules" ? " main" : "";
        return (
          <g key={name} className={"fs-layer" + state} style={{ transform: `translateY(${at(i)}px)` }} onMouseEnter={() => setHot(i)} onMouseLeave={() => setHot(null)}>
            <path className="fs-edge" d={plate(DEPTH)} />
            <path className="fs-face" d={plate()} />
            {i === 0 && (
              <g className="fs-mark">
                <ellipse cx={CX} cy="0" rx="62" ry="21" />
                <circle cx={CX} cy="0" r="9">
                  <animateMotion dur="5s" repeatCount="indefinite" path="M-62 0a62 21 0 1 0 124 0a62 21 0 1 0 -124 0" />
                </circle>
              </g>
            )}
            <g className="fs-label" style={{ opacity: open ? 1 : 0 }}>
              <line x1={CX + HW + 4} y1="0" x2="930" y2="0" />
              <circle cx="930" cy="0" r="6" />
              <text x="960" y="-22" className="fs-name">{name.toUpperCase()}</text>
              <text x="960" y="14" className="fs-tools">{tools}</text>
              <text x="960" y="46" className="fs-note">{note}</text>
            </g>
          </g>
        );
      })}
      <text x="128" y="1024" className="fs-foot">ORBIT · FINAL</text>
      {[0, 1, 2, 3, 4].map((k) => <circle key={k} cx={908 + k * 26} cy="1016" r={k === 2 ? 8 : 5} className={k === 2 ? "fs-dot on" : "fs-dot"} />)}
      <text x="1792" y="1024" textAnchor="end" className="fs-foot">7</text>
    </svg>
  );
}
