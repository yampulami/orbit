import { useEffect } from "react";
import Dropdown from "./Dropdown";
import { chooseAiModel, loadAiModels, useAiModels } from "../lib/assistantModel";

/** Which model answers. Shown only when more than one is switched on. If the chosen one was busy and another answered, it says so. */
export default function AiModelPicker() {
  const { models, chosen, via } = useAiModels();
  useEffect(() => { void loadAiModels(); }, []);
  if (models.length < 2) return null;
  const current = models.find((m) => m.id === chosen) ?? models[0];
  return (
    <div className="ac-model">
      <Dropdown className="fit up" label="Model" value={current.id} onChange={chooseAiModel}
        options={models.map((m) => ({ value: m.id, label: m.label + (m.paid ? " (paid)" : "") + (m.up ? "" : " (busy)"), hint: m.note || undefined }))} />
      {via?.fellBack && <span className="ac-model-note" role="status">{via.label} answered, because your pick was busy.</span>}
    </div>
  );
}
