import { useEffect, useRef } from "react";

/** Is this finger movement a sideways swipe? 1 = to the next tab (finger moved left), -1 = to the one before, 0 = neither.
 *  It has to be long, quick and clearly more sideways than up-and-down, so scrolling a page never changes tabs by accident. */
export function swipeStep(dx: number, dy: number, ms: number): -1 | 0 | 1 {
  if (ms > 600 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return 0;
  return dx < 0 ? 1 : -1;
}

/** The finger started on something that uses sideways movement itself: a field, a map, a draggable row, or a strip that scrolls across. */
function takesSideways(start: Element): boolean {
  if (start.closest("input, textarea, select, [contenteditable='true'], canvas, .leaflet-container, [role='dialog'], [role='slider'], .drawer, [data-noswipe]")) return true;
  for (let n: Element | null = start; n && n !== document.body; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (s.touchAction === "none" || s.touchAction === "pan-y") return true;
    if ((s.overflowX === "auto" || s.overflowX === "scroll") && n.scrollWidth > n.clientWidth + 1) return true;
  }
  return false;
}

const EDGE = 24; // the screen edges belong to the phone's own back gesture

/** On a phone, swiping sideways moves between the places on the bottom bar. Only on those pages themselves, not on pages inside them. */
export function useSwipeTabs(on: boolean, tabs: string[], path: string, go: (to: string, step: 1 | -1) => void) {
  const now = useRef({ tabs, path, go });
  now.current = { tabs, path, go };
  useEffect(() => {
    if (!on) return;
    let from: { x: number; y: number; at: number } | null = null;
    const down = (e: TouchEvent) => {
      from = null;
      const t = e.touches[0], el = e.target as Element;
      if (e.touches.length !== 1 || t.clientX < EDGE || t.clientX > window.innerWidth - EDGE) return;
      if ((window.visualViewport?.scale ?? 1) > 1.05) return; // zoomed in: a sideways drag is looking around
      // An open conversation, a window on top of the page, or selected text keeps the finger to itself.
      if (document.querySelector(".phone-chat, [aria-modal='true'], .drawer.open") || String(window.getSelection() ?? "")) return;
      if (takesSideways(el)) return;
      from = { x: t.clientX, y: t.clientY, at: Date.now() };
    };
    const pinch = (e: TouchEvent) => { if (e.touches.length > 1) from = null; };
    const up = (e: TouchEvent) => {
      if (!from) return;
      const t = e.changedTouches[0];
      const step = swipeStep(t.clientX - from.x, t.clientY - from.y, Date.now() - from.at);
      from = null;
      const here = now.current.tabs.indexOf(now.current.path);
      if (!step || here < 0) return;
      const to = now.current.tabs[here + step];
      if (to) now.current.go(to, step);
    };
    const drop = () => { from = null; };
    document.addEventListener("touchstart", down, { passive: true });
    document.addEventListener("touchmove", pinch, { passive: true });
    document.addEventListener("touchend", up, { passive: true });
    document.addEventListener("touchcancel", drop, { passive: true });
    return () => { document.removeEventListener("touchstart", down); document.removeEventListener("touchmove", pinch); document.removeEventListener("touchend", up); document.removeEventListener("touchcancel", drop); };
  }, [on]);
}
