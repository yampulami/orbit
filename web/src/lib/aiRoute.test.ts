import { describe, expect, it } from "vitest";
import { defaultModels, pickable, restKey, routingFor, tryNext, tryOrder } from "../../../supabase/functions/_shared/aiRoute";

const all = defaultModels().filter((m) => m.provider !== "cerebras");
const none = () => false;
const ids = (l: { id: string }[]) => l.map((m) => m.id);

describe("assistant model order", () => {
  it("tries the free models first and the paid backup last", () => {
    expect(ids(tryOrder(all, undefined, "", none))).toEqual(["groq-llama-70b", "groq-llama-8b", "openrouter-free", "openrouter-paid"]);
  });
  it("never lets a student choose the paid model", () => {
    expect(ids(pickable(all))).not.toContain("openrouter-paid");
    expect(tryOrder(all, "openrouter-paid", "openrouter-paid", none)[0].paid).toBeFalsy();
  });
  it("starts with the student's free choice", () => {
    expect(tryOrder(all, "groq-llama-8b", "", none)[0].id).toBe("groq-llama-8b");
  });
  it("keeps the paid backup when the free OpenRouter allowance is resting", () => {
    expect(ids(tryOrder(all, undefined, "", (k) => k === "openrouter"))).toEqual(["groq-llama-70b", "groq-llama-8b", "openrouter-paid"]);
  });
  it("goes straight to the backup when every free service is resting", () => {
    expect(ids(tryOrder(all, undefined, "", (k) => !k.endsWith(":paid")))).toEqual(["openrouter-paid"]);
  });
  it("still tries the free ones when everything is resting", () => {
    expect(tryOrder(all, undefined, "", () => true).length).toBeGreaterThan(0);
  });
  it("rests paid and free apart", () => {
    const [free, paid] = [all.find((m) => m.id === "openrouter-free")!, all.find((m) => m.paid)!];
    expect(restKey(free)).not.toBe(restKey(paid));
  });
  it("caps the paid price and refuses companies that keep the data", () => {
    expect(routingFor(all.find((m) => m.paid)!)).toMatchObject({ provider: { data_collection: "deny", max_price: { prompt: 0.1, completion: 0.4 } } });
    expect(routingFor(all[0])).toEqual({});
  });
  it("moves on when the credit has run out", () => {
    expect(tryNext(402)).toBe(true);
    expect(tryNext(413)).toBe(false);
  });
});
