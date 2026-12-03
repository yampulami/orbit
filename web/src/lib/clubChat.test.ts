import { describe, expect, it } from "vitest";
import { buildMessages, quoteText, type RawMsg } from "./clubChat";

const msg = (id: string, author_id: string, body: string, min: number, more: Partial<RawMsg> = {}): RawMsg =>
  ({ id, channel_id: "c1", org_id: "o1", author_id, body, created_at: `2026-12-03T10:${String(min).padStart(2, "0")}:00Z`, ...more });

describe("replies in a club channel", () => {
  it("quotes the answered message with its author", () => {
    const [, b] = buildMessages([msg("a", "u1", "Who has wires?", 1), msg("b", "me", "I do", 2, { reply_to: "a" })], "c1", { u1: "Sam" }, "me");
    expect(b.replyTo).toEqual({ id: "a", author: "Sam", text: "Who has wires?" });
  });
  it("says so when the original is not there, and never quotes across channels", () => {
    const rows = [msg("x", "u1", "Elsewhere", 1, { channel_id: "c2" }), msg("b", "me", "Yes", 2, { reply_to: "x" })];
    const [b] = buildMessages(rows, "c1", {}, "me");
    expect(b.replyTo?.author).toBeUndefined();
    expect(b.replyTo?.text).not.toContain("Elsewhere");
  });
  it("leaves ordinary messages without a quote", () => {
    expect(buildMessages([msg("a", "u1", "Hi", 1)], "c1", {}, "me")[0].replyTo).toBeUndefined();
  });
  it("keeps a quote to one short line and names pictures", () => {
    expect(quoteText("Look\n[[img:u1/abc.jpg]]")).toBe("Look Photo");
    expect(quoteText("a".repeat(200))).toHaveLength(90);
  });
});
