import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Check, ChevronDown, Mic, Square } from "lucide-react";
import { chooseAiModel, loadAiModels, useAiModels } from "../lib/assistantModel";

export type RobotEmotion = "reading" | "thinking";

/** A small robot that reads along: its eyes drift as you type, blink now and then, and turn amber while the assistant thinks. The side lights go red while you dictate. */
export function Robot({ emotion, textLength = 0, listening = false }: { emotion: RobotEmotion; textLength?: number; listening?: boolean }) {
  const calm = useReducedMotion();
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    if (calm || emotion === "thinking") return;
    let off = 0;
    const t = window.setInterval(() => { setBlink(true); off = window.setTimeout(() => setBlink(false), 140); }, 2800 + Math.random() * 2200);
    return () => { window.clearInterval(t); window.clearTimeout(off); };
  }, [emotion, calm]);
  const look = calm ? 0 : Math.sin(textLength * 0.45) * 6;
  const light = listening ? "listen" : emotion === "thinking" ? "think" : "read";
  return (
    <motion.div className="rb" data-light={light} aria-hidden="true" animate={calm ? undefined : { y: emotion === "thinking" ? [0, -5, 0] : [0, -2, 0] }} transition={{ y: { duration: 2.2, repeat: Infinity, ease: "easeInOut" } }}>
      <div className="rb-ears"><i /><i /></div>
      <div className="rb-head">
        <i className="rb-side l" /><i className="rb-side r" />
        <div className="rb-shell">
          <div className="rb-screen">
            <div className="rb-eyes">
              {[0, 1].map((k) => emotion === "thinking"
                ? <motion.i key={k} className="rb-eye think" animate={calm ? undefined : { y: [-1, -3, -1] }} transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }} />
                : blink ? <i key={k} className="rb-eye shut" />
                : <motion.i key={k} className="rb-eye" animate={{ x: look }} transition={{ type: "spring", stiffness: 300, damping: 25 }} />)}
            </div>
            <span className="rb-scan" />
          </div>
        </div>
      </div>
    </motion.div>
  );
}

type Recognition = { continuous: boolean; interimResults: boolean; lang: string; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start: () => void; stop: () => void };
const speech = (): (new () => Recognition) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** The assistant's input card: the text box, the model menu, dictation and send. The robot sits on the card's corner. */
export default function MascotComposer({ draft, setDraft, onSend, thinking, field, showRobot }: {
  draft: string;
  setDraft: (v: string) => void;
  onSend: () => void;
  thinking: boolean;
  field: React.RefObject<HTMLTextAreaElement | null>;
  /** The robot rides on the card once there is a conversation (before that it greets from the welcome). */
  showRobot: boolean;
}) {
  const { models, chosen, via } = useAiModels();
  const [menu, setMenu] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const canSpeak = typeof window !== "undefined" && !!speech();
  const current = models.find((m) => m.id === chosen) ?? models[0];
  const typing = draft.length > 0 || listening;
  const robot = showRobot || typing || thinking;
  const ready = !!draft.trim() && !thinking;

  useEffect(() => { void loadAiModels(); }, []);
  useEffect(() => {
    if (!menu) return;
    const away = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setMenu(false); } };
    document.addEventListener("mousedown", away);
    window.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("mousedown", away); window.removeEventListener("keydown", esc, true); };
  }, [menu]);
  useEffect(() => () => { try { rec.current?.stop(); } catch { /* already stopped */ } }, []);
  // The box grows with what is typed, up to a few lines.
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.max(46, Math.min(el.scrollHeight, 150)) + "px";
  }, [draft, field]);

  const dictate = () => {
    if (listening) { try { rec.current?.stop(); } catch { /* already stopped */ } setListening(false); return; }
    const R = speech();
    if (!R) return;
    const base = draft.trim() ? draft.trim() + " " : "";
    const r = new R();
    r.continuous = true; r.interimResults = true; r.lang = navigator.language || "en-US";
    r.onresult = (e) => { let t = ""; for (let i = 0; i < e.results.length; i++) t += e.results[i][0]?.transcript ?? ""; setDraft((base + t).slice(0, 300)); };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    try { r.start(); setListening(true); } catch { setListening(false); }
  };

  return (
    <div className="mc" data-robot={robot ? "" : undefined}>
      <AnimatePresence>
        {robot && (
          <motion.div key="robot" className="mc-robot" initial={{ opacity: 0, y: 14, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 14, scale: 0.8 }} transition={{ type: "spring", stiffness: 320, damping: 26 }}>
            <Robot emotion={thinking ? "thinking" : "reading"} textLength={draft.length} listening={listening} />
          </motion.div>
        )}
      </AnimatePresence>
      <form className="mc-card" onSubmit={(e) => { e.preventDefault(); onSend(); }}>
        <textarea
          ref={field}
          rows={1}
          value={draft}
          maxLength={300}
          placeholder={listening ? "Listening… speak your question" : thinking ? "Thinking…" : "Ask Orbit anything"}
          aria-label="Message Orbit"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSend(); } }}
        />
        <div className="mc-bar">
          <div className="mc-tools">
            {models.length > 1 && current && (
              <div className="mc-model" ref={menuRef}>
                <button type="button" className="mc-chip" aria-haspopup="listbox" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
                  <span className="mc-chip-t">{current.label}</span>
                  <ChevronDown size={13} aria-hidden="true" data-open={menu ? "" : undefined} />
                </button>
                <AnimatePresence>
                  {menu && (
                    <motion.ul className="mc-menu" role="listbox" aria-label="Model" initial={{ opacity: 0, y: 8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.96 }} transition={{ duration: 0.15 }}>
                      {models.map((m) => (
                        <li key={m.id}>
                          <button type="button" role="option" aria-selected={m.id === current.id} data-on={m.id === current.id ? "" : undefined} onClick={() => { chooseAiModel(m.id); setMenu(false); }}>
                            <span><b>{m.label}{m.up ? "" : " (busy)"}</b>{m.note && <small>{m.note}</small>}</span>
                            {m.id === current.id && <Check size={14} aria-hidden="true" />}
                          </button>
                        </li>
                      ))}
                    </motion.ul>
                  )}
                </AnimatePresence>
              </div>
            )}
            {via?.fellBack && <span className="mc-note" role="status">{via.label} answered, because your pick was busy.</span>}
          </div>
          <div className="mc-act">
            {listening && <span className="mc-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>}
            {canSpeak && (
              <button type="button" className="mc-mic" data-on={listening ? "" : undefined} aria-label={listening ? "Stop dictation" : "Dictate with your voice"} aria-pressed={listening} title={listening ? "Stop" : "Dictate"} onClick={dictate}>
                {listening ? <Square size={14} fill="currentColor" aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
              </button>
            )}
            <button type="submit" className="mc-send" aria-label="Send" data-ready={ready ? "" : undefined} disabled={!ready}><ArrowUp size={18} aria-hidden="true" /></button>
          </div>
        </div>
      </form>
    </div>
  );
}
