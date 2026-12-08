/** The filled twins of the four bar icons in icons.tsx: what an icon looks like once the liquid has filled it. Details are cut out in the bar's colour. */
const box = { width: 24, height: 24, viewBox: "0 0 24 24", "aria-hidden": true } as const;
const edge = { stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const cut = { fill: "none", stroke: "var(--surface)", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const HomeSolid = () => (
  <svg {...box}>
    <path fill="currentColor" d="M19 21H5a1 1 0 0 1-1-1v-9H1l10.327-9.388a1 1 0 0 1 1.346 0L23 11h-3v9a1 1 0 0 1-1 1z" />
    <path fill="var(--surface)" d="M8 15h8v2H8z" />
  </svg>
);

export const MessagesSolid = () => (
  <svg {...box}>
    <path {...edge} fill="currentColor" d="M6 4h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-6.5L7 20.5V17H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" />
    {[8.5, 12, 15.5].map((x) => <circle key={x} cx={x} cy="10.5" r="1.25" fill="var(--surface)" />)}
  </svg>
);

export const PlansSolid = () => (
  <svg {...box}>
    <rect {...edge} fill="currentColor" x="3.5" y="5" width="17" height="15.5" rx="3" />
    <path {...edge} d="M8 2.8v4M16 2.8v4" />
    <path {...cut} d="M5 10h14" />
    <path {...cut} d="M8.8 15.2l2.3 2.3 4.2-4.4" />
  </svg>
);

export const CampusSolid = () => (
  <svg {...box}>
    <path {...edge} fill="currentColor" d="M3 11l18-5v12L3 14v-3z" />
    <path {...edge} fill="none" d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
  </svg>
);
