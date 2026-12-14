# Orbit web

The Orbit website, live at <https://www.orbitcampus.org>: a campus feed, direct and group chats, plans and meet-up times, events and clubs, a campus map, a marketplace and roommate tools. Built with Vite, React 19, React Router, Framer Motion and Supabase.

The design system is documented in [`../DESIGN.md`](../DESIGN.md) and the product context in [`../PRODUCT.md`](../PRODUCT.md).

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
```

Copy `.env.example` to `.env.local` and add your Supabase project URL and publishable key. With no keys, or with `VITE_DEMO=1`, the app runs entirely in the browser with sample data and no sign-in.

```bash
npm run typecheck    # TypeScript only
npm test             # unit tests
npm run build        # production build into dist/
npm run preview      # serve the production build on :4173
npm run icons        # re-render the PNG app icons from public/icon.svg
```

## Where data lives

With Supabase keys set, shared data is in the database and row-level security decides who can read it. In demo mode the same screens run on sample data kept in the browser.

| Area | With Supabase |
| --- | --- |
| Sign in, profiles, friends, blocking and reporting | Database |
| Campus feed, likes, comments | Database |
| Direct messages and message requests | Database |
| Groups, group chat, hangouts and Yes/No answers | Database |
| Meet up: free times and classes shared with friends | Database |
| Events, clubs, map places and votes, marketplace | Database |
| Roommates: chores, groceries, expenses, notes | Database |
| Reminders | Database |
| Post drafts, streaks and badges, theme, pinned chats | This browser only |

## Project map

```
src/
  App.tsx        routes; most pages are loaded only when opened
  pages/         one file per screen (Feed, Chats, Plans, Campus, Profile ...)
  components/    shared pieces of the screens
  lib/           data, Supabase calls and logic, with their tests next to them
  data/          campus map files
  styles.css     one stylesheet: tokens at the top, later rules override earlier ones
public/          manifest, icons, service worker (sw.js), mascot files
scripts/         campus import, icon and database helpers
```

## Adding a campus to the map

Each university is one file in `src/data/campuses/`. A student sees the map for the campus they joined; if there is no file for it, the app falls back to a live lookup that can fail when the public map servers are busy, so add the file ahead of time.

```bash
npm run campus:add -- "Montclair State University"
```

This finds the campus on OpenStreetMap, pulls its named buildings and writes `src/data/campuses/<key>.json` with `"reviewed": false`. Open the file, fix the categories, delete anything that is not a student place (parking decks, private houses), then set `"reviewed": true`. Pass `--bbox south,west,north,east` if it picks the wrong area, or `--print` to look without writing. The key is the same normalized university name the feed uses. Map data is (c) OpenStreetMap contributors (ODbL).

## Deploying

`vercel.json` rewrites every path to `index.html` (single-page app), adds basic security headers, and caches built files for a year. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the host's environment variables. The optional ones are listed in `.env.example`.

The app is installable (web app manifest, PNG icons) and opens offline through a small service worker (`public/sw.js`). The service worker only handles this site's own files and is only registered in production builds. Supabase requests always go to the network.

## Notifications

Orbit is a website, so what it can do depends on whether it is open.

| Where | What works today |
| --- | --- |
| Orbit open and in view | The bell in the top bar lists what needs you (hangouts waiting for an answer, reminders that are due, places waiting for a vote). A reminder also pops up when its time comes, with Done and Snooze. Each kind can be turned off in Profile. |
| Orbit open in another tab | The same reminders can alert you from your device, if you allow it (Profile, or the nudges step of onboarding). This uses the browser's own Notification permission and needs no server. |
| Orbit closed | **Web push**, once the sender is set up. The app, the service worker, the database tables and the sending function are all in the repo; turning it on needs a key pair, two secrets and a schedule. See `../PUSH-SETUP.md`. |

Without that setup the bell and the in-app and device alerts above are what students get. On iPhone and iPad, push only works after Orbit is added to the Home Screen (iOS 16.4 or later).

## Accessibility notes

- Keyboard: every control is reachable; the calendar is one tab stop with arrow keys; the community picker supports arrows, Enter and Escape.
- Skip link, a title per page, and focus moves to the page content on navigation.
- Status is never color alone (hangout days add a dashed outline or a struck-through number).
- Reduced motion turns off animations; the light/dark switch still fades so it never flashes.
- Contrast was checked with axe-core in both themes.
