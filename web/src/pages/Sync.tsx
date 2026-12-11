import { useLocation } from "react-router-dom";
import { CalendarDays } from "lucide-react";
import FindTime from "../components/FindTime";

/** Find a time: it lives on the Plans page, under "Find a time". */
export default function Sync() {
  const syncWith = (useLocation().state as { syncWith?: string[] } | null)?.syncWith;
  return (
    <div className="find-page">
      <FindTime preselect={syncWith} />
      <p className="sync-foot muted"><CalendarDays size={14} aria-hidden="true" /><span>Your classes and reminders are on the My plans tab, where you can add or import them.</span></p>
    </div>
  );
}
