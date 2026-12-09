import Dropdown from "./Dropdown";
import { hangActions, YOU, type Hangout } from "../lib/hangouts";
import { useMapPlaces } from "../lib/mapPlaces";

/** Where a plan is. Whoever made it can choose or change the spot right here; everyone else just reads it. */
export default function PlanPlace({ h }: { h: Hangout }) {
  const { live: places } = useMapPlaces();
  const editable = h.by === YOU && new Date(h.when).getTime() > Date.now();
  if (!editable) return <>{h.place}</>;
  const names = places.filter((p) => p.category !== "transit").slice(0, 80).map((p) => p.name);
  const options = (names.includes(h.place) ? names : [h.place, ...names]).map((n) => ({ value: n, label: n }));
  return <span className="plan-place" onClick={(e) => e.stopPropagation()}><Dropdown className="fit quiet" label={`Where is ${h.title}?`} value={h.place} onChange={(v) => hangActions.setPlace(h.id, v)} options={options} /></span>;
}
