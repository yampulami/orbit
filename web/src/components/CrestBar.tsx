import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";

/**
 * The phone's bottom bar (700px and narrower; tablets keep the flat bar in Shell). Adapted from "Crest", a free liquid tab bar by Code and Chill (https://21st.dev/@codeandchill/components/crest-liquid-tab-bar).
 * A body of liquid lies along the bar's bottom edge: change page and its crest runs to the new tab, pinches off a bead, and the bead floods the icon
 * from underneath. Here the page decides which tab is on (links and the More button), and the colours come from Orbit's theme (see styles.css).
 */
export type CrestItem = {
  label: string;
  /** A page to go to. Without one the tab is a button (More). */
  to?: string;
  onClick?: () => void;
  expanded?: boolean;
  outline: ReactNode;
  solid: ReactNode;
  badge?: ReactNode;
};

/* Liquid geometry, as ratios of the item pitch, so the mound keeps its shape at every width. */
const K = { hillH: 0.206, hillW: 0.35, bead: 0.052, spike: 0.1, flat: 0.32, lead: 0.5, trail: 0.85 };
const SPRING_K = 260, SPRING_C = 28, V_MAX = 900; // carries the crest along
const H_K = 520, H_C = 32; // its height: stiffer, so it slumps when the bead leaves
const T_PINCH = 0.09, T_FLY = 0.1, SEGMENTS = 44, TIP = 0.3;

type Phase = "rest" | "travel" | "pinch" | "fly";
type Spot = { x: number; entry: number };

const clamp = (n: number, lo: number, hi: number) => (n < lo ? lo : n > hi ? hi : n);
const outCubic = (u: number) => 1 - Math.pow(1 - u, 3);
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** One closed path: a raised-cosine mound on the bar's bottom edge, with different half-widths (the lean) and a pointed pinch on top. */
function crestPath(H: number, cx: number, h: number, hwL: number, hwR: number, spike: number) {
  let d = `M${(cx - hwL).toFixed(2)} ${H.toFixed(2)}`;
  for (let i = 0; i <= SEGMENTS; i++) {
    const s = -1 + (2 * i) / SEGMENTS;
    const x = cx + (s < 0 ? s * hwL : s * hwR);
    const mound = 0.5 * (1 + Math.cos(Math.PI * s));
    const tip = spike > 0 ? Math.pow(Math.max(0, 1 - Math.abs(s) / TIP), 2) : 0;
    d += `L${x.toFixed(2)} ${(H - h * mound - spike * tip).toFixed(2)}`;
  }
  return d + `L${(cx + hwR).toFixed(2)} ${H.toFixed(2)}Z`;
}

export default function CrestBar({ items, active }: { items: CrestItem[]; active: number }) {
  const [flooded, setFlooded] = useState(active);
  const [booted, setBooted] = useState(false);

  const barRef = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const bodyRef = useRef<SVGPathElement>(null);
  const beadRef = useRef<SVGCircleElement>(null);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  const iconRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const count = items.length;

  /* Everything the animation loop touches lives in one ref: the springs run outside React. */
  const sim = useRef({
    W: 0, H: 0, hillH: 0, hillW: 0, beadR: 0, spikeH: 0, spots: [] as Spot[],
    active, x: 0, v: 0, h: 0, hv: 0, spike: 0,
    phase: "rest" as Phase, t0: 0, entryY: 0, beadFrom: 0, bx: 0, by: 0, br: 0,
    raf: 0, last: 0,
  });

  const draw = useCallback(() => {
    const s = sim.current, body = bodyRef.current, bead = beadRef.current;
    if (!body || !bead || !s.W) return;
    const lean = clamp(s.v / V_MAX, -1, 1), mag = Math.abs(lean);
    const front = s.hillW * (1 - K.lead * mag), back = s.hillW * (1 + K.trail * mag);
    body.setAttribute("d", crestPath(s.H, s.x, s.h, lean >= 0 ? back : front, lean >= 0 ? front : back, s.spike));
    bead.setAttribute("cx", s.bx.toFixed(2));
    bead.setAttribute("cy", s.by.toFixed(2));
    bead.setAttribute("r", s.br.toFixed(2));
  }, []);

  /* Measure the bar; false when nothing changed (or the bar is not on screen, as when a chat is open). */
  const measure = useCallback(() => {
    const s = sim.current, bar = barRef.current, svg = svgRef.current;
    if (!bar || !svg) return false;
    const b = bar.getBoundingClientRect();
    if (!b.width) return false;
    if (b.width === s.W && b.height === s.H && s.spots.length === count) return false;
    s.W = b.width;
    s.H = b.height;
    svg.setAttribute("viewBox", `0 0 ${s.W.toFixed(2)} ${s.H.toFixed(2)}`);
    s.spots = Array.from({ length: count }, (_, i) => {
      const r = itemRefs.current[i]?.getBoundingClientRect();
      const icon = iconRefs.current[i]?.getBoundingClientRect();
      return { x: r ? r.left + r.width / 2 - b.left : 0, entry: icon ? icon.bottom - b.top : s.H / 2 };
    });
    const pitch = itemRefs.current[0]?.getBoundingClientRect().width ?? 0;
    s.hillW = pitch * K.hillW;
    s.beadR = pitch * K.bead;
    s.spikeH = pitch * K.spike;
    s.hillH = Math.min(pitch * K.hillH, (s.H - (s.spots[0]?.entry ?? 0)) * 0.62); // the crest has to fit under the icon
    return true;
  }, [count]);

  const step = useCallback(function frame(now: number) {
    const s = sim.current;
    s.raf = 0;
    const target = s.spots[s.active];
    if (!target) return;
    const dt = Math.min(0.05, (now - s.last) / 1000 || 0.016);
    s.last = now;

    // integrated in small steps so a dropped frame cannot blow the springs up
    for (let rem = dt; rem > 0; rem -= 1 / 240) {
      const d = Math.min(1 / 240, rem);
      s.v += (SPRING_K * (target.x - s.x) - SPRING_C * s.v) * d;
      s.x += s.v * d;
    }
    const hTarget = s.hillH * (1 - K.flat * clamp(Math.abs(s.v) / V_MAX, 0, 1)); // speed flattens it
    for (let rem = dt; rem > 0; rem -= 1 / 240) {
      const d = Math.min(1 / 240, rem);
      s.hv += (H_K * (hTarget - s.h) - H_C * s.hv) * d;
      s.h += s.hv * d;
    }

    const t = now / 1000;
    if (s.phase === "travel" && ((Math.abs(target.x - s.x) < s.hillW * 0.14 && Math.abs(s.v) < V_MAX * 0.16) || t - s.t0 > 0.7)) {
      s.phase = "pinch";
      s.t0 = t;
    }
    if (s.phase === "pinch") {
      const u = clamp((t - s.t0) / T_PINCH, 0, 1);
      s.spike = s.spikeH * outCubic(u);
      s.br = s.beadR * u;
      s.bx = s.x;
      s.by = s.H - s.h - s.spike - s.br * 0.35;
      if (u >= 1) {
        s.phase = "fly";
        s.t0 = t;
        s.beadFrom = s.by;
        s.hv -= s.hillH * 6;
      }
    } else if (s.phase === "fly") {
      const u = clamp((t - s.t0) / T_FLY, 0, 1);
      s.spike = s.spikeH * (1 - outCubic(u));
      s.bx = s.x;
      s.by = s.beadFrom + (s.entryY - s.beadFrom) * outCubic(u);
      s.br = s.beadR * (1 - clamp((u - 0.66) / 0.34, 0, 1));
      if (u >= 1) {
        s.phase = "rest";
        s.spike = 0;
        s.br = 0;
        setFlooded(s.active); // the bead has arrived: the icon fills
      }
    }
    draw();

    if (s.phase === "rest" && Math.abs(target.x - s.x) < 0.05 && Math.abs(s.v) < 0.5 && Math.abs(hTarget - s.h) < 0.05 && Math.abs(s.hv) < 0.5) {
      s.x = target.x; s.v = 0; s.h = hTarget; s.hv = 0;
      draw();
    } else s.raf = requestAnimationFrame(frame);
  }, [draw]);

  const wake = useCallback(() => {
    const s = sim.current;
    if (s.raf) return;
    s.last = performance.now();
    s.raf = requestAnimationFrame(step);
  }, [step]);

  /* Put the liquid straight under the active tab: first paint, resize, reduced motion. */
  const settle = useCallback(() => {
    const s = sim.current, spot = s.spots[s.active];
    if (!spot) return;
    s.x = spot.x; s.v = 0; s.h = s.hillH; s.hv = 0;
    s.spike = 0; s.br = 0; s.phase = "rest";
    s.entryY = spot.entry;
    draw();
  }, [draw]);

  useEffect(() => {
    const s = sim.current;
    if (active === s.active) return;
    s.active = active;
    measure();
    const spot = s.spots[active];
    if (!spot || reducedMotion()) { settle(); setFlooded(active); return; }
    s.entryY = spot.entry;
    setFlooded(-1); // the old icon drains as the liquid leaves it
    s.phase = "travel";
    s.t0 = performance.now() / 1000;
    s.spike = 0;
    s.br = 0;
    wake();
  }, [active, measure, settle, wake]);

  /** Tapping the tab you are already on gives the crest a knock. */
  const knock = (i: number) => {
    const s = sim.current;
    if (i !== s.active || s.phase !== "rest" || reducedMotion()) return;
    s.hv += s.hillH * 5;
    wake();
  };

  useLayoutEffect(() => {
    measure();
    settle();
    const bar = barRef.current;
    if (!bar) return;
    const ro = new ResizeObserver(() => { if (measure()) settle(); });
    ro.observe(bar);
    // transitions stay off until after the first paint, or the active icon would fill itself on load
    let r2 = 0;
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setBooted(true)); });
    return () => { ro.disconnect(); cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
  }, [measure, settle]);

  useEffect(() => {
    const s = sim.current;
    return () => { if (s.raf) cancelAnimationFrame(s.raf); s.raf = 0; };
  }, []);

  return (
    <nav ref={barRef} className={"crestbar" + (booted ? " boot" : "")} aria-label="Main">
      <div className="crest-liquid" aria-hidden="true">
        <svg ref={svgRef} preserveAspectRatio="none" focusable="false">
          <path ref={bodyRef} d="" />
          <circle ref={beadRef} r="0" />
        </svg>
      </div>
      {items.map((item, i) => {
        const inner = (
          <>
            <span className="ctab-ico" ref={(el) => { iconRefs.current[i] = el; }}>
              <span className="ctab-glyph" aria-hidden="true">
                <span className="ctab-line">{item.outline}</span>
                <span className="ctab-solid">{item.solid}</span>
              </span>
              {item.badge}
            </span>
            <span className="sr">{item.label}</span>
          </>
        );
        const shared = {
          ref: (el: HTMLElement | null) => { itemRefs.current[i] = el; },
          className: "ctab" + (active === i ? " active" : ""),
          "data-on": flooded === i ? "1" : "0",
          onClick: () => { knock(i); item.onClick?.(); },
        };
        return item.to
          ? <NavLink key={item.label} to={item.to} {...shared}>{inner}</NavLink>
          : <button key={item.label} type="button" aria-expanded={item.expanded} aria-current={active === i && !item.expanded ? "page" : undefined} {...shared}>{inner}</button>;
      })}
    </nav>
  );
}
