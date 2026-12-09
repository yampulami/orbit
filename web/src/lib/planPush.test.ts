import { describe, expect, it } from "vitest";
import { planJobs } from "../../../supabase/functions/_shared/planPush";

const plan = { id: "h1", title: "Coffee", group_id: "g1", created_by: "me" };
const members = ["me", "cam", "sid", "ana"].map((user_id) => ({ group_id: "g1", user_id }));

describe("planJobs", () => {
  it("tells the others in the group, not the one who made it", () => {
    const jobs = planJobs([plan], [...members, { group_id: "g2", user_id: "leo" }], [], [], new Map([["me", "Yami"]]), new Map([["g1", "Coffee crew"]]));
    expect(jobs.map((j) => j.user)).toEqual(["cam", "sid", "ana"]);
    expect(jobs[0]).toMatchObject({ kind: "plan", item: "h1", title: "Yami planned Coffee", body: "Coffee crew · Are you in?", url: "/app/chats?tab=groups&group=g1" });
  });
  it("leaves out people who answered or are blocked either way", () => {
    const jobs = planJobs([plan], members, [{ hangout_id: "h1", user_id: "cam" }], [{ blocker_id: "sid", blocked_id: "me" }], new Map(), new Map());
    expect(jobs.map((j) => j.user)).toEqual(["ana"]);
    expect(jobs[0].title).toBe("Someone planned Coffee");
  });
});
