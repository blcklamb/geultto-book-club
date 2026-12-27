import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@supabase/admin";
import { GET } from "../route";

vi.mock("@/lib/auth", () => ({ getSessionUser: vi.fn() }));
vi.mock("@supabase/admin", () => ({ createSupabaseAdminClient: vi.fn() }));

const books = ["b1", "b2", "b3", "b4", "b5", "b6", "b7"];
const winners = books.slice(0, 6);
// b1은 3표, b2~b5는 2표, b6은 1표라 공개 순서는 b6 → b2~b5 → b1이다.
const ballots = [winners, ["b1", "b2", "b3", "b4", "b5"], ["b1"]].map((candidate_ids) => ({ candidate_ids }));

function setup(role: "admin" | "member", election: Record<string, unknown>) {
  vi.mocked(getSessionUser).mockResolvedValue({ id: "user-1", role, nickname: "회원", expiresAt: null, isDeactivated: false });
  const rows: Record<string, unknown[]> = {
    cohort_elections: [{ id: "election-1", cohort: 6, current_round: 0, reveal_step: 0, base_winners: winners, runoff_winners: [], cutoff_candidates: [], selected_ids: winners, schedule_registered_at: null, ...election }],
    cohort_election_members: [{ user_id: "user-1" }],
    cohort_book_candidates: books.map((id) => ({ id, title: id })),
    cohort_vote_rounds: [{ round: 0, seats: 6, candidate_ids: books, status: "closed" }],
    cohort_vote_ballots: ballots,
  };
  const from = (table: string) => {
    const data = rows[table] ?? [];
    const query = {
      select: () => query, eq: () => query, in: () => query, order: () => query,
      maybeSingle: async () => ({ data: data[0] ?? null, error: null }),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data, count: data.length, error: null }).then(resolve),
    };
    return query;
  };
  vi.mocked(createSupabaseAdminClient).mockReturnValue({ from } as unknown as ReturnType<typeof createSupabaseAdminClient>);
}

beforeEach(() => { vi.stubEnv("COHORT_VOTE_HMAC_SECRET", "test-secret-that-is-long-enough-123"); });

describe("GET /api/cohort-vote winner visibility", () => {
  it("does not send winner ids to a participant before the first reveal", async () => {
    setup("member", { status: "final" });
    const body = await (await GET()).json();
    expect(body.election).toMatchObject({ id: "election-1", status: "final", reveal_step: 0, selected_ids: [] });
    expect(body.election).not.toHaveProperty("base_winners");
    expect(body.election).not.toHaveProperty("runoff_winners");
    expect(body.revealedGroups).toEqual([]);
    expect(body.results).toEqual([]);
  });

  it("sends a participant only the winners revealed so far", async () => {
    setup("member", { status: "final", reveal_step: 1 });
    expect((await (await GET()).json()).election.selected_ids).toEqual(["b6"]);
    setup("member", { status: "final", reveal_step: 3 });
    expect([...(await (await GET()).json()).election.selected_ids].sort()).toEqual(winners);
  });

  it.each(["closed", "runoff"])("hides already decided winners but keeps the tied books during %s", async (status) => {
    setup("member", { status, base_winners: winners.slice(0, 5), selected_ids: [], cutoff_candidates: ["b6", "b7"] });
    const body = await (await GET()).json();
    expect(body.election).not.toHaveProperty("base_winners");
    expect(body.election.selected_ids).toEqual([]);
    expect(body.cutoffCandidates).toEqual(["b6", "b7"]);
  });

  it("gives an administrator all selected books for schedule registration", async () => {
    setup("admin", { status: "final" });
    expect((await (await GET()).json()).election.selected_ids).toEqual(winners);
  });
});
