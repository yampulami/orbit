import { useLocation } from "react-router-dom";
import FindTime from "../components/FindTime";

/** Find a time: it lives on the Plans page, under "Find a time". */
export default function Sync() {
  const syncWith = (useLocation().state as { syncWith?: string[] } | null)?.syncWith;
  return (
    <div className="find-page">
      <FindTime preselect={syncWith} />
    </div>
  );
}
