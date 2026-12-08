import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";

export type DropOption<T extends string | number> = { value: T; label: string; hint?: string };

/** A choice list in Orbit's own style, in place of the browser's. The look and motion are adapted from "Animated Dropdown" by emerald-ui (MIT,
 *  https://21st.dev/@Shatlyk1011/components/animated-dropdown): the panel pops open and the rows slide in one after another, with a line between them.
 *  Opens under the button, closes when you pick, press outside, or press Escape. Arrow keys move, Enter picks. */
export default function Dropdown<T extends string | number>({ options, value, onChange, label, className = "" }: { options: DropOption<T>[]; value: T; onChange: (v: T) => void; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const current = options.find((o) => o.value === value);
  const still = useReducedMotion();
  const away = still ? { opacity: 0 } : { opacity: 0, y: /up/.test(className) ? 10 : -10, scale: 0.95 };

  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, [open]);

  // a long list (years) opens at the current choice, and the page moves just enough to show it
  useEffect(() => {
    const ul = list.current;
    if (!open || !ul) return;
    const on = ul.querySelector<HTMLElement>('[aria-selected="true"]');
    if (on) ul.scrollTop = on.offsetTop - ul.clientHeight / 2 + on.offsetHeight / 2;
    ul.scrollIntoView({ block: "nearest" });
  }, [open]);
  // arrow keys keep the marked row in sight; the mouse never does, or the rows would move under the pointer
  const byKey = useRef(false);
  useEffect(() => {
    if (open && byKey.current) (list.current?.children[active] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" });
    byKey.current = false;
  }, [active, open]);

  const show = () => { setActive(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };
  const pick = (v: T) => { onChange(v); setOpen(false); };

  return (
    <div className={"dd " + className} ref={box} onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button
        type="button"
        className="dd-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${current?.label ?? ""}`}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => {
          if (e.key === "Escape") { if (open) e.stopPropagation(); setOpen(false); }
          else if (e.key === "ArrowDown") { e.preventDefault(); if (!open) show(); else { byKey.current = true; setActive((a) => Math.min(options.length - 1, a + 1)); } }
          else if (e.key === "ArrowUp") { e.preventDefault(); if (!open) show(); else { byKey.current = true; setActive((a) => Math.max(0, a - 1)); } }
          else if ((e.key === "Enter" || e.key === " ") && open) { e.preventDefault(); pick(options[active].value); }
        }}
      >
        <span className="dd-val">{current?.label ?? "Choose"}</span>
        <ChevronDown size={15} className="dd-chev" aria-hidden="true" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            ref={list}
            className="dd-list"
            role="listbox"
            aria-label={label}
            id={id}
            initial="hidden"
            animate="visible"
            exit="gone"
            // Pressing a row must leave the focus on the button: otherwise it jumps to the page behind, which closes the list before the click lands.
            onMouseDown={(e) => e.preventDefault()}
            variants={{ hidden: away, visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.2, ease: "easeOut" } }, gone: { ...away, transition: { duration: 0.15, ease: "easeOut" } } }}
          >
            {options.map((o, i) => (
              <motion.li key={String(o.value)} custom={i} variants={{ hidden: still ? {} : { opacity: 0, x: -20 }, visible: (n: number) => ({ opacity: 1, x: 0, transition: { delay: Math.min(n, 8) * 0.03 } }) }} role="option" aria-selected={o.value === value} data-active={i === active ? "" : undefined} onMouseEnter={() => setActive(i)} onClick={() => pick(o.value)}>
                <span>{o.label}{o.hint && <small>{o.hint}</small>}</span>
                {o.value === value && <Check size={14} aria-hidden="true" />}
              </motion.li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
