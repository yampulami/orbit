/** Replaces the browser's own "Please fill out this field" bubble, on every form in the app, with one in Orbit's style. The words are the
 *  browser's (they are already in the person's language); only the look changes. The bubble lives on <body>, outside anything React draws. */
export function installFieldTips() {
  let tip: HTMLElement | null = null;
  let field: HTMLInputElement | null = null;
  let first = true; // a form reports every bad field at once; only the first gets a bubble

  const clear = () => { tip?.remove(); field?.removeAttribute("aria-invalid"); tip = null; field = null; };
  const place = () => {
    if (!tip || !field) return;
    if (!field.isConnected) { clear(); return; }
    const r = field.getBoundingClientRect();
    tip.style.top = `${r.bottom + 8}px`;
    tip.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - tip.offsetWidth - 8))}px`;
  };

  document.addEventListener("invalid", (e) => {
    e.preventDefault();
    if (!first) return;
    first = false;
    setTimeout(() => { first = true; });
    clear();
    field = e.target as HTMLInputElement;
    tip = document.createElement("p");
    tip.className = "field-tip";
    tip.setAttribute("role", "alert");
    tip.textContent = field.validationMessage;
    field.setAttribute("aria-invalid", "true");
    document.body.append(tip);
    field.focus();
    place();
  }, true);

  const done = (e: Event) => { if (e.target === field) clear(); };
  document.addEventListener("input", done, true);
  document.addEventListener("change", done, true);
  document.addEventListener("focusout", done, true);
  document.addEventListener("scroll", place, true);
  window.addEventListener("resize", place);
}
