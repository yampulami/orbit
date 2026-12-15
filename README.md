# Orbit

Orbit is a campus-life web app: a campus feed, direct and group chats, plans and meet-up times, events and clubs, a campus map, a marketplace and roommate tools. It is live at **<https://www.orbitcampus.org>**.

It is a student capstone project and is not verified by any university.

## Capstone final presentation

| What | Link |
| --- | --- |
| Live site | **<https://www.orbitcampus.org>** |
| Demo video (MP4, 6 minutes) | [presentation/Orbit-demo.mp4](presentation/Orbit-demo.mp4) |
| Slides (PDF) | [presentation/Orbit-Final-slides.pdf](presentation/Orbit-Final-slides.pdf) |
| Slides (PowerPoint) | [presentation/Orbit-Final-slides.pptx](presentation/Orbit-Final-slides.pptx) |
| Animated slides (opens in the browser) | [Orbit Final](https://claude.ai/artifact/5JMh7hJ67R4pwszrCjjj9m) |

Team: Niko Arsenashvili, Siddant Adhikari, Sumit Yadav and Yam Pulami.

## What is in this repository

| Folder | What it is |
| --- | --- |
| [`web/`](web/README.md) | **The Orbit website.** React, Vite and Supabase. This is what runs at orbitcampus.org. |
| [`supabase/`](supabase/) | Database migrations, server functions, email templates and seed scripts. |
| [`mobile/`](mobile/README.md) | An Expo (React Native) phone app. It has fewer features than the website. |
| `src/`, `index.html` | The first prototype. Its `model.ts` is still used by the phone app. |
| `demo-schedules/`, `mascot/` | Sample class calendars and mascot artwork. |
| [`presentation/`](presentation/source/README.md) | The final presentation. |

## Run the website

You need Node.js 22.13 or newer. From this folder, in PowerShell:

```powershell
npm.cmd --prefix web install
```

```powershell
npm.cmd --prefix web run dev
```

Open the address Vite prints (normally <http://localhost:5173>).

With no Supabase keys the site runs in demo mode: sample data, no sign-in, nothing saved to a server. To connect a database, copy `web/.env.example` to `web/.env.local` and fill it in. Teammates use the development project, never the live keys; see [TEAM-WORKFLOW.md](TEAM-WORKFLOW.md).

## Run the phone app

```powershell
npm.cmd --prefix mobile ci
```

```powershell
npm.cmd run mobile
```

Scan the QR code with Expo Go. Steps and troubleshooting are in [mobile/README.md](mobile/README.md).

## Checks

Website:

```powershell
npm.cmd --prefix web run typecheck
```

```powershell
npm.cmd --prefix web test
```

First prototype and phone app (run `npm.cmd ci` in this folder first):

```powershell
npm.cmd test
```

```powershell
npm.cmd run mobile:check
```

## Contributing

Work on a branch and open a pull request, as described in [TEAM-WORKFLOW.md](TEAM-WORKFLOW.md). Never commit `.env.local` files or keys.

## Documents

**Product and design**

- [PRODUCT.md](PRODUCT.md): who Orbit is for and what it does
- [DESIGN.md](DESIGN.md): colours, type and components
- [REDESIGN-GUIDE.md](REDESIGN-GUIDE.md): how to redesign a screen without breaking others
- [CAMPUS-REDESIGN.md](CAMPUS-REDESIGN.md): the clubs and campus structure
- [COMPARISON-REPORT.md](COMPARISON-REPORT.md): the old version compared with this one

**Setting up features**

- [ACCOUNT-SETUP.md](ACCOUNT-SETUP.md): usernames, sign-in and forgotten passwords
- [EMAIL-SETUP.md](EMAIL-SETUP.md): email for missed notifications
- [PUSH-SETUP.md](PUSH-SETUP.md): alerts when Orbit is closed
- [GOOGLE-CALENDAR-SETUP.md](GOOGLE-CALENDAR-SETUP.md): importing classes
- [CAMPUS-EVENTS.md](CAMPUS-EVENTS.md): official campus events
- [EVENT-SOURCES.md](EVENT-SOURCES.md): events read from a club's own website
- [STAFF-ACCESS.md](STAFF-ACCESS.md): coordinators and staff
- [SUPABASE-PLAN.md](SUPABASE-PLAN.md): how the data moved into Supabase

**History and art prompts**

- [OVERNIGHT-PASS.md](OVERNIGHT-PASS.md)
- [FIGMA-DESIGN-PROMPT.md](FIGMA-DESIGN-PROMPT.md), [FIGMA-ICON-PROMPT.md](FIGMA-ICON-PROMPT.md)
- [ONBOARDING-FIGMA-PROMPT.md](ONBOARDING-FIGMA-PROMPT.md), [ONBOARDING-GPT-IMAGE-PROMPT.md](ONBOARDING-GPT-IMAGE-PROMPT.md)
