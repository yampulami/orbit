"use client";

// Cell Count by Louis Studios.
// 220 more hand-made React components at https://studios.lou15.com/?ref=21st-code

import React, { useCallback, useEffect, useRef } from "react";

/* Cell Count
   A single glassy cell divides again and again (1, 2, 4, 8 ... 8,192) into a
   pastel cloud of dots, bursts open from the centre, and the milestone number
   springs out of the middle in bright colours with a label above and below.
   One self-contained file, React 18+, Canvas 2D only. */

export interface CellCountProps {
  /** The milestone shown at the end, as text. Digits are coloured in turn; commas and dots become the red separator capsule. */
  value?: string;
  /** Small line above the number. */
  label?: string;
  /** Small line below the number. */
  caption?: string;
  /** Nucleus colours the dividing cells pick from (eight work best). The first one is the starting cell. */
  colors?: string[];
  /** Colours for the digits of the number, used in turn from left to right. */
  digitColors?: string[];
  /** Colour of the comma or dot separator capsules in the number. */
  separatorColor?: string;
  /** Colour of the two text lines. */
  textColor?: string;
  /** Page colour painted behind everything. */
  background?: string;
  /** Fill colour of the frosted cell membranes. */
  membrane?: string;
  /** Colour of the thin membrane rim. */
  rim?: string;
  /** Font stack for the number and both lines. */
  font?: string;
  /** How many times the cells divide (1 to 13). 13 ends on 8,192 dots. */
  generations?: number;
  /** Playback speed multiplier. 1 plays the full story in about 18 seconds. */
  speed?: number;
  /** Seconds the finished number is held before the loop starts over. */
  hold?: number;
  /** Start over from a single cell after the hold. When false the number stays. */
  loop?: boolean;
  /** Freeze the animation where it is. */
  paused?: boolean;
  /** Called each time the number has landed. */
  onComplete?: () => void;
  /** Extra class on the root element. */
  className?: string;
  /** Extra inline styles on the root element. */
  style?: React.CSSProperties;
}

/* ---------- timeline, in reference frames at 30 fps, design space 1080 x 1080 ---------- */
const D = 1080;
const CX = 538;
const CY = 545;
// the first cell's membrane centre
const CX0 = 545;
const CY0 = 537;
// membrane radius of a resting cell per generation
const HALO = [215, 185, 122, 100, 76, 55, 37, 29.5, 22, 16.6, 11.8, 8.4, 5.9, 4.2];
// window in which the cells of each generation start to divide
const GEN_START: [number, number][] = [
  [0, 0], [26, 26], [78, 83], [112, 122], [140, 152], [172, 180], [197, 207],
  [221, 233], [245, 257], [267, 278], [293, 301], [311, 319], [330, 338], [349, 357],
];
// frames from the first swell to the moment the daughters part (u = 1); they settle until u = 1.25
const GEN_DUR = [0, 24, 18, 18, 16, 16, 16, 16, 16, 15, 15, 15, 15, 15];
// how far neighbouring membranes press into each other (1 = just touching)
const CONTACT = 0.93;
// how far a freshly divided pair sits apart (half distance as a share of the membrane)
const SPLIT = 0.86;
// visible nucleus radius (half fade) as a share of the membrane, per generation
const NUCR = [0.6, 0.44, 0.47, 0.52, 0.6, 0.6, 0.66, 0.63, 0.62, 0.62, 0.62, 0.64, 0.66, 0.7];
const nucOuter = (g: number) => (NUCR[g] / 0.84) * HALO[g];
const EXPAND_A = 358;
const EXPAND_B = 394;
const BURST_A = 397.5;
const NUM_A = 408.4;
const NUM_STAGGER = 2.2;
const TOP_A = 418;
const BOT_A = 421;
const LAND = 430;
const OUT_FADE = 12;
const OUT_GROW = 18;

// early divisions are scripted so the first frames read the same every time
type Script = { ax: number; ay: number; a: number; b: number; na?: number; nb?: number };
const SCRIPT: Record<string, Script> = {
  "1:0": { ax: 0, ay: 1, a: 1, b: 2, na: 78, nb: 84 },
  "2:1": { ax: 0.35, ay: 0.94, a: 3, b: 4, na: 112, nb: 116 },
  "2:2": { ax: -0.15, ay: 0.99, a: 0, b: 5, na: 117, nb: 121 },
  "3:3": { ax: -0.1, ay: 1, a: 3, b: 1 },
  "3:4": { ax: 0.96, ay: -0.28, a: 4, b: 6 },
  "3:0": { ax: 0.98, ay: -0.2, a: 0, b: 2 },
  "3:5": { ax: 0.7, ay: -0.7, a: 5, b: 7 },
};

// physics grid cells per side (wide enough for the whole colony at every generation)
const GRID = 192;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));
const easeInOutCubic = (t: number) => {
  t = clamp01(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
// pop spring fitted to the reference: w 10.5, damping 0.66, initial kick 8
function pop(sec: number) {
  if (sec <= 0) return 0;
  const w = 10.5, z = 0.66, v0 = 8;
  const wd = w * Math.sqrt(1 - z * z);
  const c2 = (z * w - v0) / wd;
  return 1 - Math.exp(-z * w * sec) * (Math.cos(wd * sec) + c2 * Math.sin(wd * sec));
}

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseColor(c: string): [number, number, number] {
  const s = c.trim();
  if (s[0] === "#") {
    let h = s.slice(1);
    if (h.length === 3) h = h.split("").map((x) => x + x).join("");
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = s.match(/[\d.]+/g);
  if (m && m.length >= 3) {
    if (/^hsl/i.test(s)) {
      const h = (+m[0] % 360) / 360, sat = +m[1] / 100, l = +m[2] / 100;
      const q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat, p = 2 * l - q;
      const f = (t: number) => {
        t = (t + 1) % 1;
        return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
      };
      return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)];
    }
    return [+m[0], +m[1], +m[2]];
  }
  return [128, 128, 128];
}

/* ---------- simulation ---------- */
interface Sim {
  n: number;
  G: number;
  x: Float32Array; y: Float32Array;
  gen: Uint8Array; col: Uint8Array; from: Uint8Array;
  partner: Int32Array; t0: Float32Array; ax: Float32Array; ay: Float32Array;
  next: Float32Array; seed: Float32Array; rad: Float32Array; sister: Int32Array;
  step: number;
  rnd: () => number;
  nPal: number;
  head: Int32Array; link: Int32Array;
}

function makeSim(G: number, nPal: number): Sim {
  const cap = 1 << G;
  const s: Sim = {
    n: 1, G,
    x: new Float32Array(cap), y: new Float32Array(cap),
    gen: new Uint8Array(cap), col: new Uint8Array(cap), from: new Uint8Array(cap),
    partner: new Int32Array(cap).fill(-1), t0: new Float32Array(cap),
    ax: new Float32Array(cap), ay: new Float32Array(cap),
    next: new Float32Array(cap), seed: new Float32Array(cap), rad: new Float32Array(cap), sister: new Int32Array(cap).fill(-1),
    step: 0, rnd: mulberry(20261114), nPal,
    head: new Int32Array(GRID * GRID), link: new Int32Array(cap),
  };
  s.x[0] = CX0; s.y[0] = CY0; s.next[0] = G > 0 ? GEN_START[1][0] : 1e9; s.seed[0] = 0.37;
  return s;
}

// pair shape at progress u of a division from generation g-1 into g
function pairShape(g: number, u: number) {
  const rp = HALO[g - 1], rd = HALO[g];
  const swell = 1 + (g === 1 ? 0.4 : 0.28) * easeOutCubic(u / 0.17);
  const m = smooth(0.34, 0.98, u);
  const late = smooth(1.0, 1.25, u);
  const h = mix(swell * rp, rd, smooth(0.35, 0.95, u));
  const s = rd * SPLIT * (0.97 * easeInOutSine(m) + 0.03 * late);
  const k = rd * (0.9 * Math.pow(1 - m, 1.5) + 0.15) * (1 - late) * smooth(0, 0.5 * rd, s);
  const ns = Math.max(SPLIT * rd * Math.pow(clamp01((u - 0.25) / 0.72), 1.15), s);
  const nr = mix(nucOuter(g - 1), nucOuter(g), smooth(0.3, 0.75, u));
  const cf = smooth(0.3, 0.52, u);
  return { h, s, k, ns, nr, cf };
}

function startDivision(s: Sim, i: number, f: number) {
  const j = s.n++;
  const g = s.gen[i] + 1;
  const key = g + ":" + s.col[i];
  const sc = g <= 3 ? SCRIPT[key] : undefined;
  let ax: number, ay: number, a: number, b: number;
  if (sc) {
    const l = Math.hypot(sc.ax, sc.ay);
    ax = sc.ax / l; ay = sc.ay / l; a = sc.a % s.nPal; b = sc.b % s.nPal;
  } else {
    const th = s.rnd() * Math.PI * 2;
    ax = Math.cos(th); ay = Math.sin(th);
    a = s.col[i];
    b = Math.floor(s.rnd() * (s.nPal - 1));
    if (b >= a) b++;
  }
  s.from[i] = s.from[j] = s.col[i];
  s.col[i] = a; s.col[j] = b;
  s.gen[i] = s.gen[j] = g;
  s.partner[i] = j; s.partner[j] = i;
  s.sister[i] = j; s.sister[j] = i;
  s.t0[i] = s.t0[j] = f;
  s.ax[i] = s.ax[j] = ax; s.ay[i] = s.ay[j] = ay;
  s.x[j] = s.x[i]; s.y[j] = s.y[i];
  s.seed[j] = s.rnd();
  const end = f + GEN_DUR[g] * 1.02;
  if (g < s.G) {
    const w = GEN_START[g + 1];
    const pick = () => Math.max(end, w[0] + s.rnd() * (w[1] - w[0]));
    s.next[i] = sc && sc.na !== undefined ? Math.max(end, sc.na) : pick();
    s.next[j] = sc && sc.nb !== undefined ? Math.max(end, sc.nb) : pick();
  } else {
    s.next[i] = s.next[j] = 1e9;
  }
}

function radiusOf(s: Sim, i: number, f: number) {
  const p = s.partner[i];
  if (p >= 0) {
    const g = s.gen[i];
    return pairShape(g, (f - s.t0[i]) / GEN_DUR[g]).h;
  }
  return HALO[s.gen[i]];
}

function simStep(s: Sim) {
  const f = s.step * 0.5; // two physics steps per reference frame
  s.step++;
  if (f > BURST_A) return;
  const n0 = s.n;
  for (let i = 0; i < n0; i++) {
    if (s.partner[i] < 0 && s.next[i] <= f && s.gen[i] < s.G) startDivision(s, i, f);
  }
  const n = s.n;
  let maxR = 1;
  for (let i = 0; i < n; i++) {
    const r = radiusOf(s, i, f);
    s.rad[i] = r;
    if (r > maxR) maxR = r;
  }
  // pair constraint first: daughters sit either side of their shared centre
  for (let i = 0; i < n; i++) {
    const j = s.partner[i];
    if (j <= i) continue;
    const g = s.gen[i];
    const u = (f - s.t0[i]) / GEN_DUR[g];
    if (u >= 1.25) {
      s.partner[i] = s.partner[j] = -1;
      continue;
    }
    const sh = pairShape(g, u);
    const cx = (s.x[i] + s.x[j]) / 2, cy = (s.y[i] + s.y[j]) / 2;
    s.x[i] = cx - s.ax[i] * sh.s; s.y[i] = cy - s.ay[i] * sh.s;
    s.x[j] = cx + s.ax[i] * sh.s; s.y[j] = cy + s.ay[i] * sh.s;
  }
  // overlap relaxation on a grid
  const cs = maxR * 2;
  const GW = GRID;
  const head = s.head, link = s.link;
  head.fill(-1);
  const ox = CX - (GW / 2) * cs, oy = CY - (GW / 2) * cs;
  for (let i = 0; i < n; i++) {
    let gx = Math.floor((s.x[i] - ox) / cs), gy = Math.floor((s.y[i] - oy) / cs);
    gx = gx < 0 ? 0 : gx >= GW ? GW - 1 : gx;
    gy = gy < 0 ? 0 : gy >= GW ? GW - 1 : gy;
    const c = gy * GW + gx;
    link[i] = head[c];
    head[c] = i;
  }
  const KR = 0.28;
  for (let i = 0; i < n; i++) {
    let gx = Math.floor((s.x[i] - ox) / cs), gy = Math.floor((s.y[i] - oy) / cs);
    gx = gx < 0 ? 0 : gx >= GW ? GW - 1 : gx;
    gy = gy < 0 ? 0 : gy >= GW ? GW - 1 : gy;
    for (let yy = gy - 1; yy <= gy + 1; yy++) {
      if (yy < 0 || yy >= GW) continue;
      for (let xx = gx - 1; xx <= gx + 1; xx++) {
        if (xx < 0 || xx >= GW) continue;
        for (let j = head[yy * GW + xx]; j >= 0; j = link[j]) {
          if (j <= i || s.partner[i] === j) continue;
          let dx = s.x[j] - s.x[i], dy = s.y[j] - s.y[i];
          const want = (s.rad[i] + s.rad[j]) * CONTACT;
          const d2 = dx * dx + dy * dy;
          if (d2 >= want * want) continue;
          let d = Math.sqrt(d2);
          if (d < 1e-3) {
            const th = (i * 2.399 + j) % 6.283;
            dx = Math.cos(th); dy = Math.sin(th); d = 1e-3;
          } else {
            dx /= d; dy /= d;
          }
          const push = (want - d) * 0.5 * KR;
          s.x[i] -= dx * push; s.y[i] -= dy * push;
          s.x[j] += dx * push; s.y[j] += dy * push;
        }
      }
    }
  }
  // soft boundary: only cells outside the packed radius are drawn back in
  const settled = Math.max(1, n);
  let gNow = 0;
  for (let i = 0; i < n; i++) if (s.gen[i] > gNow) gNow = s.gen[i];
  const R = CONTACT * HALO[gNow] * Math.sqrt(settled / 0.85) * 0.95;
  for (let i = 0; i < n && n > 1; i++) {
    const dx = CX - s.x[i], dy = CY - s.y[i];
    const d = Math.hypot(dx, dy);
    const ex = d - R + s.rad[i];
    if (d > 1e-3) {
      let k = s.rad[i] * 0.012 * Math.min(1, d / (R + 1));
      if (ex > 0) k += Math.min(ex * 0.02, s.rad[i] * 0.06);
      s.x[i] += (dx / d) * k;
      s.y[i] += (dy / d) * k;
    }
  }
}

/* ---------- sprites ---------- */
function nucleusSprite(rgb: [number, number, number], size: number, seed: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const img = g.createImageData(size, size);
  const rnd = mulberry(seed);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / half, dy = (y + 0.5 - half) / half;
      const r = Math.sqrt(dx * dx + dy * dy);
      let a = 1 - smooth(0.6, 1.0, r);
      const edge = a * (1 - a) * 4;
      a = clamp01(a + (rnd() - 0.5) * 0.85 * edge);
      const lift = 0.08 * Math.max(0, 1 - (r * r) / 0.36);
      const o = (y * size + x) * 4;
      img.data[o] = rgb[0] + (255 - rgb[0]) * lift;
      img.data[o + 1] = rgb[1] + (255 - rgb[1]) * lift;
      img.data[o + 2] = rgb[2] + (255 - rgb[2]) * lift;
      img.data[o + 3] = a * 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function haloSprite(fill: string, rimCol: string, size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const r = size * 0.4;
  const cx = size / 2, cy = size / 2;
  const circle = (ox: number) => { g.beginPath(); g.arc(cx + ox, cy, r, 0, Math.PI * 2); };
  g.save();
  g.beginPath();
  g.rect(0, 0, size, size);
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.clip("evenodd");
  g.shadowColor = "rgba(60, 72, 68, 0.22)";
  g.shadowBlur = r * 0.12;
  g.shadowOffsetX = 4000;
  g.shadowOffsetY = r * 0.07;
  g.fillStyle = "#000000"; // ls:keep (only its shadow shows)
  circle(-4000);
  g.fill();
  g.restore();
  g.save();
  g.globalAlpha = 0.55;
  g.fillStyle = fill;
  circle(0);
  g.fill();
  g.clip();
  const gr = g.createLinearGradient(0, cy - r, 0, cy + r);
  gr.addColorStop(0, "rgba(255, 255, 255, 0.75)");
  gr.addColorStop(1, "rgba(255, 255, 255, 0.22)");
  g.globalAlpha = 1;
  g.strokeStyle = gr;
  g.lineWidth = r * 0.15;
  g.stroke();
  g.restore();
  g.strokeStyle = rimCol;
  g.lineWidth = Math.max(1, r * 0.03);
  circle(0);
  g.stroke();
  return c;
}

/* ---------- component ---------- */
const DEFAULT_COLORS = ["#8869FC", "#27C699", "#FB82C0", "#CFE537", "#7FDBF7", "#FC5E54", "#FC9037", "#FBD05D"];
const DEFAULT_DIGITS = ["#7559FD", "#FF74B2", "#00B485", "#FD7A19"];
// default type, written as a style so a restyle can swap the whole stack
const TYPE = { fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Display, Inter, Segoe UI, Roboto, system-ui, sans-serif" };
const FONT = TYPE.fontFamily;

export function CellCount({
  value = "8,000",
  label = "We just passed",
  caption = "customers",
  colors = DEFAULT_COLORS,
  digitColors = DEFAULT_DIGITS,
  separatorColor = "#F03F3C",
  textColor = "#212121",
  background = "#FDFDFD",
  membrane = "#E2E2E2",
  rim = "#DCE2DF",
  font = FONT,
  generations = 13,
  speed = 1,
  hold = 2.67,
  loop = true,
  paused = false,
  onComplete,
  className,
  style,
}: CellCountProps) {
  const rootRef = useRef(null as HTMLDivElement | null);
  const canvasRef = useRef(null as HTMLCanvasElement | null);
  const restartRef = useRef<() => void>(() => {});
  const propsRef = useRef({ value, label, caption, colors, digitColors, separatorColor, textColor, background, membrane, rim, font, generations, speed, hold, loop, paused, onComplete });
  propsRef.current = { value, label, caption, colors, digitColors, separatorColor, textColor, background, membrane, rim, font, generations, speed, hold, loop, paused, onComplete };

  const colorKey = colors.join(",") + "|" + membrane + "|" + rim;

  useEffect(() => {
    const root = rootRef.current, canvas = canvasRef.current;
    if (!root || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const P0 = propsRef.current;
    const pal = (P0.colors && P0.colors.length ? P0.colors : DEFAULT_COLORS).map(parseColor);
    const nPal = pal.length;
    const bigSprites = pal.map((c, i) => nucleusSprite(c, 288, 11 + i * 7));
    const haloSpr = haloSprite(P0.membrane, P0.rim, 128);
    // small nuclei are drawn from sprites rendered at their on-screen size (fast, crisp, no resampling)
    const smallCache = new Map<number, HTMLCanvasElement>();
    const smallSprite = (ci: number, dev: number) => {
      const px2 = Math.max(4, 2 * Math.round(dev));
      const key = ci * 1000 + px2;
      let c = smallCache.get(key);
      if (!c) { c = nucleusSprite(pal[ci], px2, 91 + ci * 5 + px2); smallCache.set(key, c); }
      return c;
    };
    const G = Math.max(1, Math.min(13, Math.round(P0.generations || 13)));
    let sim = makeSim(G, nPal);
    const reduce = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

    let W = 0, H = 0, dpr = 1, devScale = 1;
    // moving cells draw at 1x to stay smooth; the finished still picture is redrawn at the screen's real pixels
    let sharp = !!(reduce && reduce.matches);
    const resize = () => {
      const r = root.getBoundingClientRect();
      W = Math.max(1, root.clientWidth || r.width); H = Math.max(1, root.clientHeight || r.height);
      dpr = Math.min(sharp ? 2 : 1, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      draw();
    };

    let simT = 0; // seconds of story time
    let last = -1;
    let visible = true, onScreen = true;
    let landedCycle = -1;

    const cycleFrames = () => LAND + Math.max(0, propsRef.current.hold) * 30 + OUT_FADE + OUT_GROW;

    const wob = (th: number, sd: number, t: number) =>
      0.032 * Math.sin(2 * th + sd * 6.2 + 0.6 * t) +
      0.022 * Math.sin(3 * th + sd * 11.3 - 0.45 * t) +
      0.008 * Math.sin(5 * th + sd * 3.7 + 0.3 * t);

    const PTS = 72;
    const px = new Float32Array(PTS), py = new Float32Array(PTS);

    type PairSdf = { x1: number; y1: number; x2: number; y2: number; k: number; w: number };
    const sminf = (a: number, b: number, k: number) => {
      if (k <= 1e-4) return Math.min(a, b);
      const hh = clamp01(0.5 + (0.5 * (b - a)) / k);
      return mix(b, a, hh) - k * hh * (1 - hh);
    };
    // signed distance of a dividing membrane: two blobs blended by k, cut apart by a slab of half width w
    const sdf = (qx: number, qy: number, P: PairSdf, h: number) => {
      const a = Math.hypot(qx - P.x1, qy - P.y1) - h;
      const b = Math.hypot(qx - P.x2, qy - P.y2) - h;
      return sminf(a, b, P.k);
    };

    // neighbours that flatten a membrane where they press against it
    let nClip = 0;
    const clipX = new Float32Array(128), clipY = new Float32Array(128), clipH = new Float32Array(128), clipI = new Int32Array(128);
    const GAP = 3;

    // outline of a resting or dividing membrane, as points in design space
    const outline = (cx: number, cy: number, h: number, sd: number, t: number, pair?: PairSdf, self = -1, skip = -1) => {
      for (let p = 0; p < PTS; p++) {
        const th = (p / PTS) * Math.PI * 2;
        const ux = Math.cos(th), uy = Math.sin(th);
        let rho = h;
        if (pair) {
          let max = h * 3 + Math.hypot(pair.x2 - pair.x1, pair.y2 - pair.y1);
          // once the pair has parted, each half stops at the dividing plane
          let tPlane = 1e9;
          if (pair.w > 0) {
            const mx = (pair.x1 + pair.x2) / 2 - cx, my = (pair.y1 + pair.y2) / 2 - cy;
            const dm = Math.hypot(mx, my) || 1e-3;
            const un = (ux * mx + uy * my) / dm;
            if (un > 0.02) { tPlane = (dm - pair.w) / un; max = Math.min(max, tPlane); }
          }
          let lo = max, hi = max;
          const st = h * 0.06;
          for (let r = st; r < max; r += st) {
            if (sdf(cx + ux * r, cy + uy * r, pair, h) > 0) { hi = r; lo = r - st; break; }
          }
          if (lo < hi) {
            for (let it = 0; it < 8; it++) {
              const mid = (lo + hi) / 2;
              if (sdf(cx + ux * mid, cy + uy * mid, pair, h) > 0) hi = mid; else lo = mid;
            }
          }
          rho = (lo + hi) / 2;
          if (tPlane < 1e9) rho = sminf(rho, tPlane, h * 0.1);
        }
        rho *= 1 + wob(th, sd, t);
        if (self >= 0) {
          for (let c = 0; c < nClip; c++) {
            const j = clipI[c];
            if (j === self || j === skip || sim.sister[self] !== j) continue;
            const dx = clipX[c] - cx, dy = clipY[c] - cy;
            const d = Math.hypot(dx, dy);
            if (d < 1e-3 || d > h + clipH[c]) continue;
            const un = (ux * dx + uy * dy) / d;
            if (un < 0.02) continue;
            const dpl = (d * d + h * h - clipH[c] * clipH[c]) / (2 * d) - GAP / 2;
            rho = sminf(rho, dpl / un, h * 0.08);
          }
        }
        px[p] = cx + ux * rho;
        py[p] = cy + uy * rho;
      }
    };

    // the outline pulled inwards toward its own centroid
    const insetPath = (d: number) => {
      let mx = 0, my = 0;
      for (let p = 0; p < PTS; p++) { mx += px[p]; my += py[p]; }
      mx /= PTS; my /= PTS;
      for (let p = 0; p <= PTS; p++) {
        const q = p % PTS;
        const dx = px[q] - mx, dy = py[q] - my;
        const l = Math.hypot(dx, dy) || 1;
        const x = px[q] - (dx / l) * d, y = py[q] - (dy / l) * d;
        if (p === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    };

    const tracePath = (ox: number) => {
      for (let p = 0; p <= PTS; p++) {
        const a = px[p % PTS] + ox, b = py[p % PTS];
        const c = px[(p + 1) % PTS] + ox, d = py[(p + 1) % PTS];
        const mx = (a + c) / 2, my = (b + d) / 2;
        if (p === 0) ctx.moveTo(mx, my);
        else ctx.quadraticCurveTo(a, b, mx, my);
      }
      ctx.closePath();
    };

    const drawMembranePath = (h: number, alpha: number, fill: string, rimCol: string) => {
      if (alpha <= 0.003) return;
      let y0 = 1e9, y1 = -1e9;
      for (let p = 0; p < PTS; p++) { if (py[p] < y0) y0 = py[p]; if (py[p] > y1) y1 = py[p]; }
      // soft floor shadow, outside the membrane only
      ctx.save();
      ctx.beginPath();
      ctx.rect(-4000, -4000, 9000, 9000);
      tracePath(0);
      ctx.clip("evenodd");
      ctx.globalAlpha = alpha;
      ctx.shadowColor = "rgba(60, 72, 68, 0.22)";
      ctx.shadowBlur = h * 0.12 * devScale;
      ctx.shadowOffsetX = 20000 * devScale;
      ctx.shadowOffsetY = h * 0.07 * devScale;
      ctx.fillStyle = "#000000"; // ls:keep (only its shadow shows)
      ctx.beginPath();
      tracePath(-20000);
      ctx.fill();
      ctx.restore();
      // frosted body
      ctx.save();
      ctx.globalAlpha = alpha * 0.5;
      ctx.fillStyle = fill;
      ctx.beginPath();
      tracePath(0);
      ctx.fill();
      // inner sheen, brighter at the top
      ctx.clip();
      const gr = ctx.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, "rgba(255, 255, 255, 0.6)");
      gr.addColorStop(1, "rgba(255, 255, 255, 0.2)");
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = gr;
      ctx.lineWidth = h * 0.09;
      ctx.stroke();
      // second, inner edge of the glassy dish
      ctx.globalAlpha = alpha * 0.35;
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = Math.max(0.8 / devScale, h * 0.007);
      ctx.beginPath();
      insetPath(h * 0.065);
      ctx.stroke();
      ctx.restore();
      // thin rim
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = Math.max(1.1 / devScale, h * 0.012);
      ctx.beginPath();
      tracePath(0);
      ctx.stroke();
      ctx.restore();
    };

    const draw = () => {
      const P = propsRef.current;
      const S = Math.min(W, H);
      const k = S / D;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = P.background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const sc = dpr * k;
      devScale = sc;
      ctx.setTransform(sc, 0, 0, sc, dpr * (W - S) / 2, dpr * (H - S) / 2);

      const total = cycleFrames();
      const rm = !!(reduce && reduce.matches);
      let fr = simT * 30;
      if (rm) fr = LAND + 1;
      else if (P.loop) fr = fr % total;
      else fr = Math.min(fr, LAND + 1);
      if (!rm && P.loop) {
        const cyc = Math.floor((simT * 30) / total);
        if (fr >= LAND && landedCycle !== cyc) { landedCycle = cyc; P.onComplete && P.onComplete(); }
      } else if (fr >= LAND && landedCycle < 0) { landedCycle = 0; P.onComplete && P.onComplete(); }

      const tsec = fr / 30;
      // advance physics to this frame (restart when the loop wraps)
      if (fr < BURST_A + 10) {
        const target = Math.floor(fr * 2);
        if (sim.step > target + 1) sim = makeSim(G, nPal);
        let guard = 0;
        while (sim.step <= target && guard++ < 2000) simStep(sim);
        drawCells(fr, tsec, k, 1, 1);
      }
      // outro: a fresh cell grows back in before the loop restarts
      if (P.loop && !rm && fr > total - OUT_GROW) {
        const u = (fr - (total - OUT_GROW)) / OUT_GROW;
        const g = easeOutCubic(u);
        drawIntroCell((fr - total) / 30, k, mix(0.55, 1, g), clamp01(u * 1.6));
      }
      drawNumber(fr, k, total, rm);
    };

    const tmpPair = { x1: 0, y1: 0, x2: 0, y2: 0, k: 0, w: 0 };

    // resting nucleus sits a little off centre in its membrane and drifts slowly
    const offX = (sd: number, h: number, t: number) => 0.052 * h * Math.cos(sd * 6.283 + 0.551) + 0.015 * h * Math.sin(t * 0.9 + sd * 7);
    const offY = (sd: number, h: number, t: number) => 0.052 * h * Math.sin(sd * 6.283 + 0.551) + 0.015 * h * Math.cos(t * 0.7 + sd * 4);
    const haloA = (g: number) => mix(1, 0.25, smooth(4, 9, g)) + 0.5 * smooth(10, 13, g);

    const nucleus = (x: number, y: number, r: number, ci: number, alpha: number, k: number, sd: number, t: number) => {
      if (alpha <= 0.003) return;
      const dev = r * k * dpr;
      const spr = dev > 16 ? bigSprites[ci % nPal] : smallSprite(ci % nPal, dev);
      const sx = 1 + 0.035 * Math.sin(t * 1.1 + sd * 9), sy = 1 + 0.035 * Math.cos(t * 0.9 + sd * 5);
      ctx.globalAlpha = alpha;
      if (dev < 40) {
        ctx.drawImage(spr, x - r * sx, y - r * sy, 2 * r * sx, 2 * r * sy);
        return;
      }
      // large nuclei are stamped as three soft lobes so their outline is organic, not a perfect disc
      const r0 = r * 0.9;
      ctx.drawImage(spr, x - r0 * sx, y - r0 * sy, 2 * r0 * sx, 2 * r0 * sy);
      for (let l = 0; l < 2; l++) {
        const an = sd * 17 + l * 2.6 + 0.25 * Math.sin(t * 0.6 + l);
        const rl = r * (0.74 + 0.05 * l);
        const ox = Math.cos(an) * r * 0.2, oy = Math.sin(an) * r * 0.2;
        ctx.globalAlpha = alpha * 0.85;
        ctx.drawImage(spr, x + ox - rl, y + oy - rl, 2 * rl, 2 * rl);
      }
    };

    const drawIntroCell = (t: number, k: number, scl: number, alpha: number) => {
      const P = propsRef.current;
      const h = HALO[0] * scl;
      outline(CX0, CY0, h, 0.37, t);
      drawMembranePath(h, alpha, P.membrane, P.rim);
      nucleus(CX0 + offX(0.37, h, t), CY0 + offY(0.37, h, t), nucOuter(0) * scl, 0, alpha, k, 0.37, t);
      ctx.globalAlpha = 1;
    };

    const drawCells = (fr: number, t: number, k: number, _a: number, _b: number) => {
      const P = propsRef.current;
      const s = sim;
      const n = s.n;
      // story-level transforms: late expansion and the burst
      const ex = 1 + 0.36 * easeInOutSine((fr - EXPAND_A) / (EXPAND_B - EXPAND_A));
      const bf = fr - BURST_A;
      const burst = bf > 0;
      const Rnow = CONTACT * HALO[s.G] * Math.sqrt(n / 0.85) * ex;
      const hole = burst ? 55 * bf : 0;
      const drift = burst ? 3 * bf : 0;
      const fade = burst ? 1 - smooth(5, 10, bf) : 1;
      // dots grow a little as the colony spreads out
      const grow = mix(1, 1.45, smooth(EXPAND_A, EXPAND_B, fr));
      if (fade <= 0) return;
      const place = (x: number, y: number, out: number[], sd = 0.5) => {
        let dx = (x - CX) * ex, dy = (y - CY) * ex;
        if (burst) {
          const d = Math.hypot(dx, dy) || 1e-3;
          const rho = clamp01(d / Rnow);
          const nd = d + hole * Math.pow(1 - rho, 0.6) * (0.8 + 0.4 * sd) + drift;
          dx *= nd / d; dy *= nd / d;
        }
        out[0] = CX + dx; out[1] = CY + dy;
      };
      const pos = [0, 0], pos2 = [0, 0];
      // once the cells are tiny their membranes read as one soft frosted disc
      const tone = smooth(GEN_START[10][0], GEN_START[11][1], fr);
      if (tone > 0.003) {
        let rMax = 0;
        for (let i = 0; i < n; i++) {
          const d = Math.hypot(s.x[i] - CX, s.y[i] - CY);
          if (d > rMax) rMax = d;
        }
        const outer = (rMax * ex + HALO[s.gen[0]]) * (burst ? 1 : 1) + drift;
        const inner = burst ? Math.max(0, hole * 0.8) : 0;
        const [mr, mg, mb] = parseColor(P.membrane);
        const grd = ctx.createRadialGradient(CX, CY, inner, CX, CY, outer + 6);
        const a0 = 0.7 * tone;
        grd.addColorStop(0, `rgba(${mr}, ${mg}, ${mb}, ${burst ? 0 : a0})`);
        grd.addColorStop(burst ? Math.min(0.99, 0.1 + (inner / (outer + 6)) * 0.9) : 0.02, `rgba(${mr}, ${mg}, ${mb}, ${a0})`);
        grd.addColorStop(Math.max(0.5, (outer - 10) / (outer + 6)), `rgba(${mr}, ${mg}, ${mb}, ${a0})`);
        grd.addColorStop(1, `rgba(${mr}, ${mg}, ${mb}, 0)`);
        ctx.globalAlpha = fade * (1 - smooth(0, 3, bf));
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(CX, CY, outer + 6, 0, Math.PI * 2);
        ctx.fill();
      }
      const own = 1 - tone;
      // big membranes press flat against their neighbours
      nClip = 0;
      if (n <= 128 && HALO[s.gen[0]] * k * dpr > 26) {
        for (let i = 0; i < n; i++) {
          let h = HALO[s.gen[i]];
          if (s.partner[i] >= 0) h = pairShape(s.gen[i], (fr - s.t0[i]) / GEN_DUR[s.gen[i]]).h;
          place(s.x[i], s.y[i], pos);
          clipX[nClip] = pos[0]; clipY[nClip] = pos[1]; clipH[nClip] = h; clipI[nClip] = i; nClip++;
        }
      }
      // membranes
      for (let i = 0; i < n; i++) {
        const j = s.partner[i];
        if (j >= 0 && j < i) continue;
        const sd = s.seed[i];
        if (j >= 0) {
          const g = s.gen[i];
          const u = (fr - s.t0[i]) / GEN_DUR[g];
          const sh = pairShape(g, u);
          place(s.x[i], s.y[i], pos); place(s.x[j], s.y[j], pos2);
          // a dividing cell's membrane swells and shows clearly, then fades to its generation's level
          const ha = fade * Math.min(1, mix(haloA(g - 1) + 0.35, haloA(g), smooth(0.45, 1.1, u)));
          if (sh.h * k * dpr > 26) {
            const mx = (pos[0] + pos2[0]) / 2, my = (pos[1] + pos2[1]) / 2;
            tmpPair.x1 = pos[0]; tmpPair.y1 = pos[1]; tmpPair.x2 = pos2[0]; tmpPair.y2 = pos2[1]; tmpPair.k = sh.k;
            tmpPair.w = (GAP / 2) * smooth(0.9, 1.0, u);
            if (tmpPair.w <= 0) {
              outline(mx, my, sh.h, sd, t, tmpPair, i, j);
              drawMembranePath(sh.h, ha, P.membrane, P.rim);
            } else {
              outline(pos[0], pos[1], sh.h, sd, t, tmpPair, i, j);
              drawMembranePath(sh.h, ha, P.membrane, P.rim);
              outline(pos2[0], pos2[1], sh.h, s.seed[j], t, tmpPair, j, i);
              drawMembranePath(sh.h, ha, P.membrane, P.rim);
            }
          } else {
            if (ha * own <= 0.01) continue;
            ctx.globalAlpha = ha * own;
            const q = sh.h / 0.4;
            ctx.drawImage(haloSpr, pos[0] - q, pos[1] - q, 2 * q, 2 * q);
            ctx.drawImage(haloSpr, pos2[0] - q, pos2[1] - q, 2 * q, 2 * q);
          }
        } else {
          const h = HALO[s.gen[i]];
          place(s.x[i], s.y[i], pos, sd);
          const ha = fade * haloA(s.gen[i]);
          if (h * k * dpr > 26) {
            outline(pos[0], pos[1], h, sd, t, undefined, i, -1);
            drawMembranePath(h, ha, P.membrane, P.rim);
          } else {
            if (ha * own <= 0.01) continue;
            ctx.globalAlpha = ha * own;
            const q = (h / 0.4) * grow;
            ctx.drawImage(haloSpr, pos[0] - q, pos[1] - q, 2 * q, 2 * q);
          }
        }
      }
      // nuclei on top
      for (let i = 0; i < n; i++) {
        const j = s.partner[i];
        const sd = s.seed[i];
        const g = s.gen[i];
        if (j >= 0) {
          const sh = pairShape(g, (fr - s.t0[i]) / GEN_DUR[g]);
          const cx = (s.x[i] + s.x[j]) / 2, cy = (s.y[i] + s.y[j]) / 2;
          const sign = i < j ? -1 : 1;
          const a = i < j ? i : j;
          const bl = smooth(0.3, 1, (fr - s.t0[i]) / GEN_DUR[g]);
          const hh = HALO[g];
          const nx = cx + sign * s.ax[i] * sh.ns + mix(offX(s.seed[a], hh, t), offX(sd, hh, t), bl);
          const ny = cy + sign * s.ay[i] * sh.ns + mix(offY(s.seed[a], hh, t), offY(sd, hh, t), bl);
          place(nx, ny, pos);
          if (sh.cf < 1) nucleus(pos[0], pos[1], sh.nr, s.from[i], fade, k, sd, t);
          if (sh.cf > 0) nucleus(pos[0], pos[1], sh.nr, s.col[i], fade * sh.cf, k, sd, t);
        } else {
          const h = HALO[g];
          place(s.x[i] + offX(sd, h, t), s.y[i] + offY(sd, h, t), pos, sd);
          const r = nucOuter(g) * grow;
          nucleus(pos[0], pos[1], r, s.col[i], fade * (1 - 0.25 * smooth(9, 12, g)), k, sd, t);
        }
      }
      ctx.globalAlpha = 1;
    };

    // number and labels
    let metricFont = "";
    let capRatio = 0.7;
    const measure = (f: string) => {
      if (metricFont === f) return;
      metricFont = f;
      ctx.save();
      ctx.font = `800 100px ${f}`;
      const m = ctx.measureText("0");
      capRatio = (m.actualBoundingBoxAscent || 70) / 100;
      ctx.restore();
    };

    const drawNumber = (fr: number, k: number, total: number, rm: boolean) => {
      const P = propsRef.current;
      if (fr < NUM_A - 1) return;
      measure(P.font);
      let outA = 1, outBlur = 0, outS = 1;
      if (P.loop && !rm) {
        const o = smooth(total - OUT_GROW - OUT_FADE, total - OUT_GROW, fr);
        outA = 1 - o; outBlur = 10 * o; outS = 1 - 0.06 * o;
        if (outA <= 0) return;
      }
      const capH = 196;
      const fs = capH / capRatio;
      const base = 628;
      const DA = 181.5, SA = 76;
      const chars = Array.from(P.value);
      const isSep = (c: string) => c === "," || c === "." || c === "'" || c === " ";
      let wsum = 0;
      for (const c of chars) wsum += isSep(c) ? SA : DA;
      let x = 539.25 - wsum / 2;
      const mid = (chars.length - 1) / 2;
      const dcols = P.digitColors && P.digitColors.length ? P.digitColors : DEFAULT_DIGITS;
      let di = 0;
      ctx.save();
      ctx.translate(540, 530);
      ctx.scale(outS, outS);
      ctx.translate(-540, -530);
      const canFilter = false; // canvas blur is too slow on built-in graphics
      if (outBlur > 0.05 && canFilter) ctx.filter = `blur(${outBlur * k * dpr}px)`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.font = `800 ${fs}px ${P.font}`;
      // long numbers shrink to stay inside the stage
      const fit = Math.min(1, 1010 / wsum);
      ctx.save();
      ctx.translate(539.25, 530);
      ctx.scale(fit, fit);
      ctx.translate(-539.25, -530);
      chars.forEach((c, idx) => {
        const adv = isSep(c) ? SA : DA;
        const cx = x + adv / 2;
        x += adv;
        const t0 = rm ? -1e3 : NUM_A + NUM_STAGGER * Math.abs(idx - mid);
        const s = rm ? 1 : pop((fr - t0) / 30);
        if (s <= 0.002) { if (!isSep(c)) di++; return; }
        const gx = 540 + (cx - 540) * s;
        const gy = base - capH / 2;
        ctx.save();
        ctx.globalAlpha = outA;
        ctx.translate(gx, gy);
        ctx.scale(s, s);
        if (isSep(c)) {
          if (c !== " ") {
            ctx.strokeStyle = P.separatorColor;
            ctx.lineCap = "round";
            ctx.lineWidth = 36;
            ctx.beginPath();
            const ox = -6;
            if (c === ",") { ctx.moveTo(ox + 5.5, capH / 2 - 20); ctx.lineTo(ox - 5.5, capH / 2 + 25); }
            else { ctx.moveTo(ox, capH / 2 - 18); ctx.lineTo(ox - 0.5, capH / 2 - 17); }
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = dcols[di % dcols.length];
          di++;
          ctx.fillText(c, 0, capH / 2);
        }
        ctx.restore();
      });
      ctx.restore();
      // labels
      const lab = (txt: string, a0: number, baseY: number) => {
        if (!txt) return;
        const tt = rm ? 99 : fr - a0;
        if (tt <= 0) return;
        const kk = clamp01(tt / 8);
        const op = kk * outA;
        const blur = 14 * Math.pow(1 - clamp01(tt / 7), 1.5);
        const dy = 26 * (1 - easeOutCubic(tt / 12));
        ctx.save();
        ctx.globalAlpha = op;
        if (canFilter) ctx.filter = blur + outBlur > 0.05 ? `blur(${(blur + outBlur) * k * dpr}px)` : "none";
        ctx.fillStyle = P.textColor;
        ctx.font = `400 58px ${P.font}`;
        ctx.textAlign = "center";
        const w = ctx.measureText(txt).width;
        const lf = w > 1000 ? 1000 / w : 1;
        ctx.translate(539, baseY + dy);
        ctx.scale(lf, lf);
        ctx.fillText(txt, 0, 0);
        ctx.restore();
      };
      lab(P.label, TOP_A, 392);
      lab(P.caption, BOT_A, 725);
      ctx.restore();
    };

    let raf = 0;
    const frame = (now: number) => {
      raf = 0;
      const P = propsRef.current;
      if (last >= 0 && now - last < 30) { schedule(); return; }
      if (last < 0) last = now;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!P.paused && !(reduce && reduce.matches)) simT += dt * Math.max(0, P.speed);
      draw();
      // once the number has landed, hold a still picture instead of redrawing it forever
      if (!P.loop && simT * 30 > Math.max(LAND, TOP_A, BOT_A) + 45) { if (!sharp) { sharp = true; resize(); } return; }
      schedule();
    };
    const schedule = () => {
      if (raf || !visible || !onScreen) return;
      if (reduce && reduce.matches) return;
      raf = requestAnimationFrame(frame);
    };
    const wake = () => { last = -1; schedule(); };

    restartRef.current = () => {
      simT = 0;
      sharp = false;
      sim = makeSim(G, nPal);
      landedCycle = -1;
      draw();
      wake();
    };

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    ro && ro.observe(root);
    window.addEventListener("resize", resize);
    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver((es) => {
      onScreen = es.some((e) => e.isIntersecting);
      if (onScreen) wake(); else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }) : null;
    io && io.observe(root);
    const vis = () => {
      visible = document.visibilityState !== "hidden";
      if (visible) wake(); else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    };
    document.addEventListener("visibilitychange", vis);
    const rmChange = () => { draw(); wake(); };
    reduce && reduce.addEventListener && reduce.addEventListener("change", rmChange);
    resize();
    wake();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro && ro.disconnect();
      io && io.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", vis);
      reduce && reduce.removeEventListener && reduce.removeEventListener("change", rmChange);
    };
  }, [colorKey, generations]);

  const replay = useCallback(() => restartRef.current(), []);
  const aria = [label, value, caption].filter(Boolean).join(" ");

  return (
    <div
      ref={rootRef}
      className={["ls-cell-count", className].filter(Boolean).join(" ")}
      role="button"
      tabIndex={0}
      aria-label={`${aria}. Press to replay.`}
      onClick={replay}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); replay(); }
      }}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: 360,
        overflow: "hidden",
        background,
        cursor: "pointer",
        outline: "none",
        borderRadius: 0,
        ...style,
      }}
    >
      <style>{`.ls-cell-count:focus-visible{box-shadow:inset 0 0 0 3px ${separatorColor};}`}</style>
      <canvas ref={canvasRef} aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} />
    </div>
  );
}

export default CellCount;
