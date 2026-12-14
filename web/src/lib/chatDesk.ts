import { useSyncExternalStore } from "react";
import { previewOf } from "./media";

/** What the wide Chats workspace tells the conversation it is showing. Without one, Messages and Groups draw their own lists, as on phones and tablets. */
export type Desk = {
  /** The conversation or group picked in the inbox. */
  id: string;
  mode: "chat" | "new-message" | "new-group" | "friends";
  onOpen: (id: string) => void;
  /** The details column, or null while it is closed. */
  side: HTMLElement | null;
  detailsOpen: boolean;
  openDetails: (open: boolean) => void;
};

const query = () => (typeof matchMedia === "undefined" ? null : matchMedia("(min-width: 1000px)"));
const subscribe = (cb: () => void) => { const m = query(); m?.addEventListener("change", cb); return () => m?.removeEventListener("change", cb); };
export const useIsDesk = () => useSyncExternalStore(subscribe, () => query()?.matches ?? false, () => false);

/** Conversations pinned to the top of the inbox, remembered on this device. */
const PINS = "orbit-chat-pins";
const read = (): string[] => { try { return JSON.parse(localStorage.getItem(PINS) ?? "[]") as string[]; } catch { return []; } };
let pins = read();
const subs = new Set<() => void>();
export function togglePin(key: string) {
  pins = pins.includes(key) ? pins.filter((k) => k !== key) : [...pins, key];
  try { localStorage.setItem(PINS, JSON.stringify(pins)); } catch { /* it still pins until the page closes */ }
  subs.forEach((f) => f());
}
export const usePins = () => useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => pins);

/** Demo-only conversations, kept in memory, for when there is no database. */
export type SampleMsg = { mine: boolean; text: string };
let sample: Record<string, SampleMsg[]> = {
  Maya: [{ mine: false, text: "Are you coming to the club fair tomorrow?" }],
  Jordan: [{ mine: false, text: "Still good for carpooling Thursday?" }, { mine: true, text: "Yes, 8:30 at the north lot." }],
  "Hamilton Hall 3F": [{ mine: false, text: "Pizza in the lounge at 7!" }],
};
const sampleSubs = new Set<() => void>();
export function sendSample(to: string, text: string) {
  // The conversation you just wrote in moves to the top, as it does with a database.
  sample = { [to]: [...sample[to], { mine: true, text }], ...Object.fromEntries(Object.entries(sample).filter(([k]) => k !== to)) };
  sampleSubs.forEach((f) => f());
}
export const useSample = () => useSyncExternalStore((cb) => { sampleSubs.add(cb); return () => { sampleSubs.delete(cb); }; }, () => sample);
export const samplePreview = (msgs: SampleMsg[]) => (msgs.length ? previewOf(msgs[msgs.length - 1].text) : "No messages yet");
