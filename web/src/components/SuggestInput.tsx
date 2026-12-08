import { useId, useState, type KeyboardEvent } from "react";

/** A text box with suggestions in Orbit's own style, in place of the browser's datalist. Typing your own answer is always allowed. */
export default function SuggestInput({ value, onChange, options, id, placeholder }: { value: string; onChange: (v: string) => void; options: string[]; id?: string; placeholder?: string }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const list = useId();
  const typed = value.trim().toLowerCase();
  const matches = options.filter((o) => o.toLowerCase().includes(typed) && o.toLowerCase() !== typed).slice(0, 8);
  const shown = open && matches.length > 0;
  const pick = (v: string) => { onChange(v); setOpen(false); setActive(-1); };
  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(matches.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter" && shown && matches[active]) { e.preventDefault(); pick(matches[active]); }
    else if (e.key === "Escape" && shown) { e.stopPropagation(); setOpen(false); }
  };
  return (
    <div className="dd suggest">
      <input id={id} role="combobox" aria-expanded={shown} aria-controls={list} aria-autocomplete="list" autoComplete="off" value={value} placeholder={placeholder}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={keys} />
      {shown && (
        <ul className="dd-list" role="listbox" id={list}>
          {matches.map((m, i) => (
            // mousedown, not click: it has to land before the box loses focus and the list closes
            <li key={m} role="option" aria-selected={false} data-active={i === active ? "" : undefined} onMouseDown={(e) => { e.preventDefault(); pick(m); }} onMouseEnter={() => setActive(i)}>{m}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
