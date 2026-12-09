import { useEffect } from "react";

/** The "•••" menus are plain `<details>` elements, which stay open until you press them again. This closes any that are open when you tap or click
 *  anywhere else, or press Escape (and puts focus back on the button, so the keyboard is not lost). */
const MENUS = "details.convo-more[open], details.ev-menu[open]";

export function useCloseMenus() {
  useEffect(() => {
    const away = (e: Event) => {
      const t = e.target as Node | null;
      document.querySelectorAll<HTMLDetailsElement>(MENUS).forEach((d) => { if (!t || !d.contains(t)) d.removeAttribute("open"); });
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      document.querySelectorAll<HTMLDetailsElement>(MENUS).forEach((d) => {
        d.removeAttribute("open");
        if (d.contains(document.activeElement)) d.querySelector<HTMLElement>("summary")?.focus();
      });
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", esc); };
  }, []);
}
