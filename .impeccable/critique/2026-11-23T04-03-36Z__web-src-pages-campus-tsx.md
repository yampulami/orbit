---
target: "the Campus tab: Events, Clubs, club creation flow, inside a club, Review"
total_score: 24
max_score: 40
na_heuristics: 
p0_count: 1
p1_count: 2
target_identity: "file:C:\\Users\\yamii\\OneDrive\\Desktop\\CS CAPSTONE CODEX\\web\\src\\pages\\Campus.tsx"
target_fingerprint: "sha256:576e84e02e903be0d26e6ca1935d8d3ac42308f132db9fe5b3c7ac1a9d9d0602"
target_path: "C:\\Users\\yamii\\OneDrive\\Desktop\\CS CAPSTONE CODEX\\web\\src\\pages\\Campus.tsx"
timestamp: 2026-11-23T04-03-36Z
slug: web-src-pages-campus-tsx
---
Method: dual-agent (A: design review in the browser, B: detector and overlay evidence, isolated).

# Critique: Campus tab (Events, Clubs, club flow, inside a club, Review)

Total 24/40 (Acceptable). Heuristics: 1=3, 2=3, 3=2, 4=2, 5=2, 6=3, 7=3, 8=2, 9=2, 10=2.

Detector: source scan on 20 files exit 0 (no findings). Browser overlay (499px pane): viewport-edge on Events (real), flat type hierarchy on Events (probably false positive), glow shadow on Clubs and inside a club (likely false positive, decorative), skipped heading level h1 to h3 inside a club (real, minor).

Design specificity: partly authored (club rail, Omega step bar, Review with Change links, honest status copy); inside-a-club layout and Manage kanban are generic Slack/Discord and stock kanban.

Strengths: application flow craft; honest state language; coherent flat system in both themes.

Priority issues:
- [P0] People drawer is transparent on phone: styles.css flat override (about line 5383) beats the phone rule (about line 2897). Fix: re-assert background in the phone media query.
- [P1] Events page wider than a 390px screen (columns 513px in a 358px container). Fix: min-width:0 on .ev-top and .cevents children.
- [P1] Chat Send button spills off phone screen. Fix: input flex:1 min-width:0, Send 44px square.
- [P2] Manage "Coming up" lists other clubs' events; overdue line has no action; work buried on phone.
- [P2] Approve, Pause, Let in, Decline, Remove and message delete have no undo.
- [P3] Review nests a card and shows two accent Approve buttons.

Personas: Jordan (club vs circle unexplained, adviser gate, empty Clubs tab, Pods jargon); Casey (transparent drawer, sideways scroll, clipped Send, orb over content, small tap targets); Sam (tabs without panels or roving focus, swatches named by number, Trust button label plus aria-pressed, no focus move or announce on step change, errors not linked to fields).

Questions: adviser-less students; is the Discord-style club page right; could Omega own the bare states.
