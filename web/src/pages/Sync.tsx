import { useLocation } from "react-router-dom";
import FindTime from "../components/FindTime";

/** Meet up: finding a time and Free now, one part of the Plans page. */
export default function Sync({ status = false }: { /** Arrived to set a status. */ status?: boolean }) {
  const syncWith = (useLocation().state as { syncWith?: string[] } | null)?.syncWith;
  return (
    <div className="find-page">
      <FindTime preselect={syncWith} status={status} />
    </div>
  );
}
