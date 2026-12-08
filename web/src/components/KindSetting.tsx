import { useState } from "react";
import { setKind, useIsStaff, type Kind } from "../lib/accountKind";

const OPTIONS: { value: Kind; label: string }[] = [{ value: "student", label: "Student" }, { value: "staff", label: "Staff" }];

/** In Settings: whether you are a student or work at the school. */
export default function KindSetting({ userId }: { userId: string }) {
  const staff = useIsStaff();
  const [error, setError] = useState("");
  return (
    <section className="track">
      <div>
        <h2>I am</h2>
        <p className="muted">{staff ? "Orbit asks for your work hours and leaves out graduation and roommates." : "Orbit asks for your classes. Choose Staff if you work here."}</p>
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <div className="segment" role="radiogroup" aria-label="Student or staff">
        {OPTIONS.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={(staff ? "staff" : "student") === o.value} onClick={() => { setError(""); void setKind(userId, o.value).then((problem) => setError(problem ?? "")); }}>{o.label}</button>
        ))}
      </div>
    </section>
  );
}
