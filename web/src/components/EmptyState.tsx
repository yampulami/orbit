import type { LucideIcon } from "lucide-react";
import { lazy, Suspense, type ReactNode } from "react";
import Orb from "./Orb";
// Downloaded on first use: he brings the 3D library with him. If that fails, the empty state simply goes without.
const OmegaMini = lazy(() => import("./OmegaMini").catch(() => ({ default: () => <></> })));
import type { OrbMood } from "../lib/orbGaze";

/** The friendly "nothing here yet" screen: Omega standing there doing little things (the orb if he cannot load), a line that says what this place is for, and the one thing to do next. */
export default function EmptyState({ title, children, action, mood = "idle" }: { icon?: LucideIcon; title: string; children?: ReactNode; action?: ReactNode; mood?: OrbMood }) {
  return (
    <div className="empty-state" role="status">
      <Suspense fallback={<div className="empty-omega" style={{ width: 184, height: 92 }} />}>
        <OmegaMini width={184} height={92} scale={0.5} className="empty-omega" fallback={<Orb size={56} variant="violet" mood={mood} className="empty-orb" />} />
      </Suspense>
      <h2>{title}</h2>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  );
}
