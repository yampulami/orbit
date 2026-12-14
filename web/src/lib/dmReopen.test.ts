import { describe, expect, it, vi } from "vitest";

const ME = "22222222-bbbb", SID = "33333333-cccc";

// The list the app would show is what gets written to the cache after every change.
const list = vi.hoisted(() => ({ ids: [] as string[] }));
vi.mock("./localCache", () => ({ readCache: () => null, writeCache: (_: string, __: string, threads: { id: string }[]) => { list.ids = threads.map((t) => t.id); } }));

// A database that already holds the conversation: making a second one is refused, and the lookup finds the first.
vi.mock("./supabase", () => ({
  supabase: {
    from: (table: string) => ({
      insert: async () => ({ error: { message: "duplicate key value" } }),
      select: () => ({ or: () => ({ limit: async () => ({ data: [{ id: "with-sid" }] }) }), limit: async () => ({ data: table === "campus_memberships" ? [{ campus_key: "c" }] : [] }) }),
    }),
  },
}));
vi.mock("./dmDb", async (real) => ({
  ...(await real<typeof import("./dmDb")>()),
  loadDms: async () => ({
    me: ME,
    conversations: [{ id: "with-sid", user_low: ME, user_high: SID, updated_at: "2026-12-14T10:00:00Z" }],
    messages: [{ id: "m1", conversation_id: "with-sid", sender_id: SID, body: "hi", read_at: null, created_at: "2026-12-14T10:00:00Z" }],
    names: { [ME]: "Me", [SID]: "Sid" },
  }),
  loadPeople: async () => [],
}));
vi.mock("./people", async (real) => ({ ...(await real<typeof import("./people")>()), watchTables: () => () => undefined, staleLimiter: () => () => false }));
vi.mock("./privateDb", () => ({ dbRun: () => undefined, refreshOnReturn: () => () => undefined }));
vi.mock("./nudge", () => ({ fetchChange: async () => null, listenRooms: () => undefined, sendNudge: () => undefined }));
vi.mock("./active", () => ({ syncActive: () => undefined }));

describe("opening a chat you removed", () => {
  it("brings that same conversation back, so Message can show it", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
    const { bindDms, dmActions } = await import("./dms");
    bindDms(ME);
    await vi.waitFor(() => expect(list.ids).toEqual(["with-sid"]));
    dmActions.removeConversation("with-sid");
    expect(list.ids).toEqual([]);
    expect(await dmActions.start(SID)).toBe("with-sid");
    expect(list.ids).toEqual(["with-sid"]);
  });
});
