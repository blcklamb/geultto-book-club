import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@supabase/admin";
import { POST } from "../route";

vi.mock("@/lib/auth", () => ({ getSessionUser: vi.fn() }));
vi.mock("@supabase/admin", () => ({ createSupabaseAdminClient: vi.fn() }));

const electionId = "22222222-2222-4222-8222-222222222222";
const rpc = vi.fn();

function setup({ role = "admin", election = {} as Record<string, unknown> | null } = {}) {
  vi.mocked(getSessionUser).mockResolvedValue({ id: "user-1", role: role as "admin" | "member", nickname: "운영자", expiresAt: null, isDeactivated: false });
  const rows: Record<string, unknown> = {
    cohort_elections: election && { id: electionId, status: "voting", schedule_registered_at: null, ...election },
    cohort_election_members: { user_id: "user-1" },
  };
  const from = (table: string) => {
    const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: rows[table], error: null }) };
    return query;
  };
  vi.mocked(createSupabaseAdminClient).mockReturnValue({ from, rpc } as unknown as ReturnType<typeof createSupabaseAdminClient>);
}
const reset = (id: string = electionId) => POST(new NextRequest("http://localhost/api/cohort-vote", { method: "POST", body: JSON.stringify({ action: "reset", electionId: id }) }));

beforeEach(() => { rpc.mockReset().mockResolvedValue({ error: null }); });

describe("POST /api/cohort-vote reset", () => {
  it.each(["setup", "voting", "closed", "runoff", "final"])("lets an administrator reset during %s", async (status) => {
    setup({ election: { status } });
    expect((await reset()).status).toBe(200);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("reset_cohort_vote", { p_election_id: electionId });
  });

  it("rejects a cohort member who is not an administrator", async () => {
    setup({ role: "member" });
    expect((await reset()).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("does not reset a newer election from a stale screen", async () => {
    setup();
    expect((await reset("99999999-9999-4999-8999-999999999999")).status).toBe(409);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses after schedules are registered", async () => {
    setup({ election: { status: "final", schedule_registered_at: "2026-12-20T00:00:00Z" } });
    const response = await reset();
    expect(response.status).toBe(409);
    expect((await response.json()).message).toContain("일정이 등록");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports a conflict when the database rejects the reset and 404 when nothing exists", async () => {
    setup();
    rpc.mockResolvedValue({ error: { message: "schedules are already registered" } });
    expect((await reset()).status).toBe(409);
    setup({ election: null });
    expect((await reset()).status).toBe(404);
  });
});
