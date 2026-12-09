import { describe, expect, it } from "vitest";
import { findGroupFor, groupNameFor } from "./sameGroup";
import type { Group } from "./hangTypes";

const group = (id: string, members: string[], ids?: Record<string, string>, at?: string): Group =>
  ({ id, name: id, members, ids, messages: at ? [{ id: "m", author: "You", text: "hi", at }] : [] });
const cam = { id: "u-cam", name: "Cam Lee" }, sid = { id: "u-sid", name: "Siddant" };

describe("findGroupFor", () => {
  it("finds the group with exactly those people, by id", () => {
    const g = group("trio", ["You", "Cam", "Siddant"], { You: "me", Cam: "u-cam", Siddant: "u-sid" });
    expect(findGroupFor([g], [sid, cam])?.id).toBe("trio");
  });
  it("does not use a group with someone extra or someone missing", () => {
    const g = group("trio", ["You", "Cam", "Siddant"], { You: "me", Cam: "u-cam", Siddant: "u-sid" });
    expect(findGroupFor([g], [cam])).toBeUndefined();
    expect(findGroupFor([g], [cam, sid, { id: "u-x", name: "X" }])).toBeUndefined();
  });
  it("is not fooled by someone else with the same name", () => {
    const g = group("other", ["You", "Siddant"], { You: "me", Siddant: "u-someone-else" });
    expect(findGroupFor([g], [sid])).toBeUndefined();
  });
  it("matches by name without a database, and takes the one talked in last", () => {
    const old = group("old", ["You", "Siddant"], undefined, "2026-01-01T00:00:00Z"), recent = group("recent", ["You", "Siddant"], undefined, "2026-12-01T00:00:00Z");
    expect(findGroupFor([old, recent], [sid])?.id).toBe("recent");
  });
});

describe("groupNameFor", () => {
  it("names a group after its people", () => {
    expect(groupNameFor([cam], "Yami P")).toBe("Cam and Yami");
    expect(groupNameFor([cam, sid], "Yami")).toBe("Cam, Siddant and Yami");
    expect(groupNameFor([cam, sid])).toBe("Cam and Siddant");
    expect(groupNameFor([cam, sid, { name: "Ana" }, { name: "Leo" }], "Yami")).toBe("Cam, Siddant, Ana +2");
  });
});
