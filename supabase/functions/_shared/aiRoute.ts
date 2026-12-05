/** Which AI models the assistant function uses, and in what order. Pure (no Deno, no network) so the app's tests can check it.
 *  The rule that matters for the bill: a paid model is never picked by a student. It is only tried after the free ones have failed. */

export type ModelDef = { id: string; label: string; provider: string; model: string; note?: string; paid?: boolean };

export const defaultModels = (groqModel = ""): ModelDef[] => [
  { id: "groq-llama-70b", label: "Llama 3.3 70B (Groq)", provider: "groq", model: groqModel || "llama-3.3-70b-versatile", note: "Best all-rounder" },
  { id: "groq-llama-8b", label: "Llama 3.1 8B (Groq)", provider: "groq", model: "llama-3.1-8b-instant", note: "Fastest, simpler answers" },
  { id: "cerebras-gpt-oss", label: "GPT-OSS 120B (Cerebras)", provider: "cerebras", model: "gpt-oss-120b", note: "Strong reasoning, very fast" },
  { id: "openrouter-free", label: "Gemma 4 31B (OpenRouter, free)", provider: "openrouter", model: "google/gemma-4-31b-it:free", note: "Free, limited per day" },
  { id: "openrouter-paid", label: "Orbit backup", provider: "openrouter", model: "openai/gpt-oss-120b", note: "Used only when the free ones cannot answer", paid: true },
];

/** The models a student can see and choose: free ones only. */
export const pickable = (models: ModelDef[]) => models.filter((m) => !m.paid);

/** A service that keeps failing is rested for a while. Paid and free are counted apart, so a used-up free allowance cannot rest the paid backup too. */
export const restKey = (m: ModelDef) => (m.paid ? `${m.provider}:paid` : m.provider);

/** The models to try for one question: the student's free choice first, then up to two other free ones, then one paid backup. */
export function tryOrder(models: ModelDef[], wantedId: string | undefined, defaultId: string, resting: (key: string) => boolean): ModelDef[] {
  const free = pickable(models);
  const first = free.find((m) => m.id === wantedId) ?? free.find((m) => m.id === defaultId) ?? free[0];
  const order = first ? [first, ...free.filter((m) => m.id !== first.id)] : [];
  const ready = order.filter((m) => !resting(restKey(m)));
  const backup = models.find((m) => m.paid && !resting(restKey(m)));
  const freeTries = (ready.length || backup ? ready : order).slice(0, 3);
  return backup ? [...freeTries, backup] : freeTries;
}

/** Extra request settings for OpenRouter: never use a company that keeps or trains on what students type, and for the paid model never pay more
 *  than these dollars per million tokens. */
export function routingFor(m: ModelDef): Record<string, unknown> {
  if (m.provider !== "openrouter") return {};
  return { provider: { data_collection: "deny", require_parameters: true, ...(m.paid ? { sort: "price", max_price: { prompt: 0.1, completion: 0.4 } } : {}) } };
}

/** Whether a failed answer is worth trying the next model for. 402 is OpenRouter saying the credit or the key's limit is used up. */
export const tryNext = (status: number) => status === 0 || status >= 500 || [400, 401, 402, 403, 404, 429].includes(status);
