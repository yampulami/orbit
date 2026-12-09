---
target: the Alumni page, desktop
total_score: 24
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 3
target_identity: "file:C:\\Users\\yamii\\OneDrive\\Desktop\\CS CAPSTONE CODEX\\web\\src\\pages\\Alumni.tsx"
target_fingerprint: "sha256:ec61b6da0dac7c523905af3997324d112b8e0af6877358c9f8948a3d81b0962f"
target_path: "C:\\Users\\yamii\\OneDrive\\Desktop\\CS CAPSTONE CODEX\\web\\src\\pages\\Alumni.tsx"
timestamp: 2026-11-25T05-36-32Z
slug: web-src-pages-alumni-tsx
---
Method: dual-agent (A: a3bc96f9f0df71b06 · B: adef2c223f49aff1b)

# Alumni page critique (desktop)

## Design Health Score: 24/40 (Acceptable)

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of system status | 2 | Grad claims not in the Review badge (Campus.tsx reviewCount); no nav badge for incoming requests |
| 2 | Match with real world | 3 | "Coordinator" unexplained |
| 3 | User control and freedom | 2 | No withdraw of request or claim, no correction of verified year; Escape drops the draft |
| 4 | Consistency and standards | 3 | Graduate confirm has no Undo |
| 5 | Error prevention | 1 | Starters overwrite notes; blank listings save; one-click permanent confirm |
| 6 | Recognition over recall | 3 | Incoming requests omit shared clubs |
| 7 | Flexibility and efficiency | 2 | Tab and most filters not in URL |
| 8 | Aesthetic and minimalist | 3 | Setup and filters take too much room |
| 9 | Error recovery | 2 | Failed decline loses reason (GradQueue.tsx); failed listing removal silent |
| 10 | Help | 3 | Verification process and wait not explained |

## Design specificity
The idea is Orbit's (verified badge, shared club, consent before chat, personal-email path); the screen is largely a generic directory and undersells the shared-club hook. "3 graduates at 3 places" with chips of 1 advertises emptiness.

Detector: CLI 0 findings. Overlay 1 dark-glow on body with no matching element (false positive). Contrast: no failures among text checked (lowest 4.66:1 page, 4.82:1 dialog). Dialog focus trap and Escape work.

## What's working
1. Card order and shared-club sorting. 2. Ask sheet starters and privacy line. 3. Live listing preview.

## Priority issues
1. [P1] Reachability: notifications and emails open the directory, not the request or chat (notifsDb.ts, send-notification-emails); can list without a personal email (mail falls back to the school address); warning not shown on listing tab. Fix: deep links, nav badge, require personal email before listing. (harden)
2. [P1] Coordinator step: claims not counted or deep-linked, queue far down; little to verify against; no Undo or revoke while the server message says to ask a coordinator; years start at 2018 though DB allows 1990. (harden)
3. [P1] Ask: starters overwrite typed text (confirmed); draft lost on close; cursor at position 0 of the prefill; prefill alone sendable; page scrolls behind dialog (scrollY 0 to 385); can re-ask immediately after decline. (harden)
4. [P2] Setup and filters outrank the club connection. Fix: From-your-clubs section, company chips only when count is 2+, one-line graduation panel until due. (layout, bolder)
5. [P2] Empty states wrong (only listed grad told to be first; students see same headline); blank listing saves. (onboard)

## Persona red flags
First-timer: graduation form before the why; Send looks ready on a prefill. Edge-case tester: older years missing, verified typo permanent, instant listing removal. Screen reader: card headings are companies; tabs lack aria-controls and tabpanel; assistant orb is aria-hidden but focusable.

## Minor
wifi icon on success toasts; "Requested" reads as status but is a button; assistant orb covers the how-it-works list; read errors look like an empty campus; heading outline nests how-it-works under graduation; 300-person cap with no paging; key moments understated.

## Questions
Who from my clubs got where I want to go? Draft listings before verification? Graduate-set monthly intro limit? What records can a coordinator really check?

## Not seen rendered
Requests with data, accept and message, claimed and verified states, coordinator queue.
