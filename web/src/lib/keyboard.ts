import { useEffect } from "react";

/** Fields that bring up the on-screen keyboard. */
const TYPES = "textarea, [contenteditable='true'], input:not([type]), input[type='text'], input[type='search'], input[type='email'], input[type='url'], input[type='tel'], input[type='password'], input[type='number']";
/** The message boxes at the bottom of a DM, a group chat and a club channel. */
const CHAT_BOX = ".comment-form, .cc-compose";

/** On a phone, keep what you are typing above the keyboard. The page is told how much of the screen is still visible (`--vvh`, `--vvt`, `--kb`)
 *  and whether someone is typing (`body[data-typing]`: "chat" for a message box, "field" for anything else); the styles do the rest. */
export function useKeyboard(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const vv = window.visualViewport;
    const root = document.documentElement.style;
    let leave = 0, show = 0;

    const measure = () => {
      const h = vv?.height ?? window.innerHeight, top = vv?.offsetTop ?? 0;
      root.setProperty("--vvh", `${Math.round(h)}px`);
      root.setProperty("--vvt", `${Math.round(top)}px`);
      root.setProperty("--kb", `${Math.max(0, Math.round(window.innerHeight - h - top))}px`);
    };
    const field = () => { const a = document.activeElement; return a instanceof HTMLElement && a.matches(TYPES) ? a : null; };
    // Once the keyboard has settled: a chat shows its newest message, and any other field is moved up if it is hidden.
    const reveal = () => {
      window.clearTimeout(show);
      show = window.setTimeout(() => {
        const el = field();
        if (!el) return;
        if (el.closest(CHAT_BOX)) {
          const list = el.closest(".convo, .cc-pane")?.querySelector(".bubbles, .cc-msgs");
          if (list) list.scrollTop = list.scrollHeight;
          return;
        }
        const r = el.getBoundingClientRect(), top = vv?.offsetTop ?? 0, h = vv?.height ?? window.innerHeight;
        if (r.top < top + 60 || r.bottom > top + h - 16) el.scrollIntoView({ block: "center" });
      }, 250);
    };
    const resize = () => { measure(); reveal(); };
    const focus = () => {
      const el = field();
      if (!el) return;
      window.clearTimeout(leave);
      document.body.dataset.typing = el.closest(CHAT_BOX) ? "chat" : "field";
      resize();
    };
    // Wait a moment before putting things back, so a tap on a button next to the field still lands where the button was.
    const blur = () => { window.clearTimeout(leave); leave = window.setTimeout(() => { if (!field()) delete document.body.dataset.typing; }, 200); };
    // Pressing Send (or the buttons beside it) keeps the keyboard up.
    const keep = (e: MouseEvent) => { if (field() && (e.target as Element).closest?.(`:is(${CHAT_BOX}) button`)) e.preventDefault(); };

    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", blur);
    document.addEventListener("mousedown", keep);
    vv?.addEventListener("resize", resize);
    vv?.addEventListener("scroll", measure);
    measure();
    return () => {
      window.clearTimeout(leave); window.clearTimeout(show);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", blur);
      document.removeEventListener("mousedown", keep);
      vv?.removeEventListener("resize", resize);
      vv?.removeEventListener("scroll", measure);
      delete document.body.dataset.typing;
    };
  }, [on]);
}
