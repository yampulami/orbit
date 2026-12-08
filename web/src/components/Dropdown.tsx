import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { SweepLi } from "./Sweep";

export type DropOption<T extends string | number> = { value: T; label: string; hint?: string };

/** A choice list in Orbit's own style, in place of the browser's. Opens under the button, closes when you pick, press outside, or press Escape. Arrow keys move, Enter picks. */
export default function Dropdown<T extends string | number>({ options, value, onChange, label, className = "" }: { options: DropOption<T>[]; value: T; onChange: (v: T) => void; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const current = options.find((o) => o.value === value);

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
  useEffect(() => { if (open) (list.current?.children[active] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" }); }, [active, open]);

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
          else if (e.key === "ArrowDown") { e.preventDefault(); if (!open) show(); else setActive((a) => Math.min(options.length - 1, a + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); if (!open) show(); else setActive((a) => Math.max(0, a - 1)); }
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
            variants={{ hidden: { opacity: 0, y: -6 }, visible: { opacity: 1, y: 0, transition: { duration: 0.14, staggerChildren: 0.025, delayChildren: 0.03 } }, gone: { opacity: 0, y: -6, transition: { duration: 0.1 } } }}
          >
            {options.map((o, i) => (
              <SweepLi key={String(o.value)} role="option" aria-selected={o.value === value} data-active={i === active ? "" : undefined} onMouseEnter={() => setActive(i)} onClick={() => pick(o.value)}>
                <span>{o.label}{o.hint && <small>{o.hint}</small>}</span>
                {o.value === value && <Check size={14} aria-hidden="true" />}
              </SweepLi>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
