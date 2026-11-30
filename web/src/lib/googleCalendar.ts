/** Import classes straight from Google Calendar. Everything happens in the browser: Google asks the student to allow read-only access, Orbit reads the
 *  repeating events, and only the classes the student ticks are saved. The access pass Google gives is used once and never stored or sent to our servers.
 *  Set up with VITE_GOOGLE_CLIENT_ID (see GOOGLE-CALENDAR-SETUP.md). Without it the button is not shown. */
import { mergeClasses, type IcsResult, type ImportedClass } from "./icsImport";

export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || "";
export const googleCalendarReady = !!GOOGLE_CLIENT_ID;
const SCOPE = "https://www.googleapis.com/auth/calendar.readonly";
const API = "https://www.googleapis.com/calendar/v3";

export type GoogleEvent = {
  status?: string; summary?: string; location?: string; recurrence?: string[]; recurringEventId?: string;
  start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string };
};

const CODES: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const pad = (n: number) => String(n).padStart(2, "0");

/** The moment a weekly rule stops, or null if it runs on. */
function endsAt(rule: string, first: Date): Date | null {
  const until = /UNTIL=(\d{4})(\d{2})(\d{2})/i.exec(rule);
  if (until) return new Date(+until[1], +until[2] - 1, +until[3], 23, 59);
  const count = /COUNT=(\d+)/i.exec(rule);
  if (!count) return null;
  const perWeek = (/BYDAY=([^;]+)/i.exec(rule)?.[1].split(",").length) || 1;
  const every = Number(/INTERVAL=(\d+)/i.exec(rule)?.[1] ?? 1);
  return new Date(first.getTime() + Math.ceil(Number(count[1]) / perWeek) * every * 7 * 86400_000);
}

/** Pure: Google's events in, weekly classes out. Only events that repeat weekly and have not ended become classes; one-off and all-day events are
 *  counted and left out. Changed single dates of a series are ignored (the series itself is what counts). Times are read in this device's time. */
export function googleEventsToClasses(events: GoogleEvent[], now = new Date()): IcsResult {
  const out: ImportedClass[] = [];
  let skipped = 0;
  for (const ev of events) {
    if (ev.status === "cancelled" || ev.recurringEventId) continue;
    const rule = ev.recurrence?.find((r) => r.startsWith("RRULE:"));
    if (!rule || !/FREQ=WEEKLY/i.test(rule) || !ev.start?.dateTime || !ev.end?.dateTime) { skipped++; continue; }
    const s = new Date(ev.start.dateTime), e = new Date(ev.end.dateTime);
    const stop = endsAt(rule, s);
    if (stop && stop < now) continue; // last term's classes
    const by = /BYDAY=([^;]+)/i.exec(rule)?.[1];
    const days = by ? by.split(",").map((d) => CODES[d.replace(/[^A-Z]/gi, "").slice(-2).toUpperCase()]).filter((d) => d !== undefined) : [s.getDay()];
    const start = s.getHours() * 60 + s.getMinutes(), end = e.getHours() * 60 + e.getMinutes();
    const name = (ev.summary ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!name || days.length === 0 || end <= start) { skipped++; continue; }
    const place = (ev.location ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
    out.push({ name, days, start: `${pad(s.getHours())}:${pad(s.getMinutes())}`, end: `${pad(e.getHours())}:${pad(e.getMinutes())}`, ...(place ? { place } : {}) });
  }
  return { classes: mergeClasses(out), skipped };
}

// ---- talking to Google ----
type TokenResponse = { access_token?: string; error?: string };
type TokenClient = { requestAccessToken: () => void };
type Gis = { accounts: { oauth2: { initTokenClient: (o: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type?: string }) => void }) => TokenClient } } };
const gis = () => (window as unknown as { google?: Gis }).google;

let loading: Promise<boolean> | null = null;
/** Loads Google's sign in script ahead of time, so the sign in window opens straight from the click (browsers block it otherwise). */
export function loadGoogle(): Promise<boolean> {
  if (gis()?.accounts?.oauth2) return Promise.resolve(true);
  loading ??= new Promise<boolean>((done) => {
    const el = document.createElement("script");
    el.src = "https://accounts.google.com/gsi/client";
    el.async = true;
    el.onload = () => done(true);
    el.onerror = () => { loading = null; el.remove(); done(false); };
    document.head.appendChild(el);
  });
  return loading;
}

/** Opens Google's window and resolves to a short-lived pass, or throws a message to show. Call it directly from a click. */
function askGoogle(): Promise<string> {
  const g = gis();
  if (!g?.accounts?.oauth2) { void loadGoogle(); return Promise.reject(new Error("Google is still loading. Try again in a moment.")); }
  return new Promise((done, fail) => {
    g.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID, scope: SCOPE,
      callback: (r) => (r.access_token ? done(r.access_token) : fail(new Error("Google did not allow access, so nothing was imported."))),
      error_callback: (e) => fail(new Error(e.type === "popup_failed_to_open" ? "Your browser blocked Google's window. Allow pop-ups for Orbit and try again." : "The Google window was closed, so nothing was imported.")),
    }).requestAccessToken();
  });
}

async function read<T>(token: string, path: string): Promise<T> {
  const res = await fetch(API + path, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(res.status === 403 ? "Google did not let Orbit read the calendar. Tick the calendar permission when Google asks." : "Google Calendar did not answer. Try again in a moment.");
  return (await res.json()) as T;
}

/** Holiday and birthday calendars never hold classes. */
export const worthReading = (id: string) => !/#holiday@|#contacts@|addressbook#/.test(id);

/** The whole import: sign in, read every calendar the student has switched on, and return the weekly classes found. */
export async function importFromGoogle(now = new Date()): Promise<IcsResult> {
  const token = await askGoogle();
  const list = await read<{ items?: { id: string; selected?: boolean; primary?: boolean }[] }>(token, "/users/me/calendarList?maxResults=100");
  const calendars = (list.items ?? []).filter((c) => (c.primary || c.selected) && worthReading(c.id)).slice(0, 12);
  const since = new Date(now.getTime() - 150 * 86400_000).toISOString();
  const fields = "nextPageToken,items(status,summary,location,recurrence,recurringEventId,start,end)";
  const events: GoogleEvent[] = [];
  for (const cal of calendars) {
    let page = "";
    for (let i = 0; i < 5; i++) {
      const got = await read<{ items?: GoogleEvent[]; nextPageToken?: string }>(token, `/calendars/${encodeURIComponent(cal.id)}/events?singleEvents=false&maxResults=2500&timeMin=${encodeURIComponent(since)}&fields=${encodeURIComponent(fields)}${page ? `&pageToken=${page}` : ""}`);
      events.push(...(got.items ?? []));
      if (!got.nextPageToken) break;
      page = encodeURIComponent(got.nextPageToken);
    }
  }
  return googleEventsToClasses(events, now);
}
