import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const EASE = "cubic-bezier(.2,.85,.25,1)";
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A popup that grows out of the button you pressed and goes back into it. It holds the focus, locks the page behind it, and closes on Escape, the round X or a click outside. */
export default function Popup({ title, description, from, onClose, children, footer, label }: {
  title: ReactNode; description?: ReactNode; /** the button it grows out of */ from?: DOMRect | null; onClose: () => void; children: ReactNode; footer?: ReactNode; label?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const latest = useRef(onClose);
  latest.current = onClose;
  const titleId = useId();

  // where the panel starts: on the button it came from
  const offset = () => {
    const p = panel.current?.getBoundingClientRect();
    if (!p || !from || from.width === 0) return { x: 0, y: 14, s: 0.96 };
    return { x: from.left + from.width / 2 - (p.left + p.width / 2), y: from.top + from.height / 2 - (p.top + p.height / 2), s: 0.35 };
  };

  useLayoutEffect(() => {
    if (reduced()) return;
    const o = offset();
    panel.current?.animate([{ transform: `translate(${o.x}px,${o.y}px) scale(${o.s})`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 460, easing: EASE });
    veil.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: "ease-out" });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    if (reduced() || !panel.current) { latest.current(); return; }
    const o = offset();
    const a = panel.current.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${o.x}px,${o.y}px) scale(${o.s})`, opacity: 0 }], { duration: 300, easing: EASE, fill: "forwards" });
    veil.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" });
    a.finished.then(() => latest.current()).catch(() => latest.current());
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const { overflow, paddingRight } = document.body.style;
    const gap = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;
    const raf = requestAnimationFrame(() => {
      const first = Array.from(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).find((el) => !el.hasAttribute("data-pop-close"));
      (first ?? panel.current)?.focus({ preventScroll: true });
    });
    const key = (k: KeyboardEvent) => { if (k.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  const trap = (k: React.KeyboardEvent<HTMLDivElement>) => {
    if (k.key !== "Tab") return;
    const items = Array.from(k.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
    if (items.length === 0) return;
    const first = items[0], last = items[items.length - 1];
    if (k.shiftKey && (document.activeElement === first || document.activeElement === k.currentTarget)) { k.preventDefault(); last.focus(); }
    else if (!k.shiftKey && document.activeElement === last) { k.preventDefault(); first.focus(); }
  };

  return createPortal(
    <div className="pop-layer">
      <div ref={veil} className="pop-veil" aria-hidden="true" onClick={close} />
      <div className="pop-wrap">
        <div ref={panel} className="pop" role="dialog" aria-modal="true" aria-labelledby={label ? undefined : titleId} aria-label={label} tabIndex={-1} onKeyDown={trap}>
          <button type="button" className="pop-x" data-pop-close="" aria-label="Close" onClick={close}><X size={16} aria-hidden="true" /></button>
          <header className="pop-head"><h2 id={titleId}>{title}</h2>{description && <p>{description}</p>}</header>
          <div className="pop-body">{children}</div>
          {footer && <footer className="pop-foot">{footer}</footer>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
