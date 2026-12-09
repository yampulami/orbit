---
target: the Campus tab, round 2 (desktop)
total_score: 27
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:C:\\Users\\yamii\\OneDrive\\Desktop\\CS CAPSTONE CODEX\\web\\src\\pages\\Campus.tsx"
target_fingerprint: "sha256:576e84e02e903be0d26e6ca1935d8d3ac42308f132db9fe5b3c7ac1a9d9d0602"
target_path: "C:\\Users\\yamii\\OneDrive\\Desktop\\CS CAPSTONE CODEX\\web\\src\\pages\\Campus.tsx"
timestamp: 2026-11-23T04-22-13Z
slug: web-src-pages-campus-tsx
---
Method: dual-agent (A: design review, B: detector and overlay, isolated). Desktop only.

# Critique round 2: Campus tab

Total 27/40 (Acceptable). Heuristics: 1=3, 2=3, 3=3, 4=2, 5=3, 6=3, 7=2, 8=2, 9=3, 10=3.

Detector: CLI exit 0 on 22 files. Browser overlay: low-contrast (Review tab count 2.27:1, real), skipped-heading (Club, Manage, Review, real), pulsing-dot (Review Live dot, real), bounce-easing (Omega pop-up, deliberate), flat-type-hierarchy (borderline), dark-glow (unproven, body-level).

Priority issues:
- [P1] Review selected tab count fails contrast in both themes.
- [P1] The flow column changes width every step; the event form is 241px wide with a 15px question.
- [P2] Event list noisy: date shown three times; Up next card indented 36px without a container.
- [P2] Task board does not reflow with the People drawer open.
- [P2] Approve has no undo.
- [P3] Review application is a seven-row full-width table.

Typography: about 18 font sizes, stragglers beside 14px, almost all weights 500 to 700, chat lines about 100 characters. Colour: only Review tab count fails; placeholder about 3:1; day numerals use club hue.

Copy: "tap" on desktop; duplicate intro lines in Club Events; adviser requirement appears late; optional fields unmarked; vague "Answer".
