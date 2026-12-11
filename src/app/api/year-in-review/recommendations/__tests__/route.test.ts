import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  load: vi.fn(), recommend: vi.fn(), upsert: vi.fn(),
}));

vi.mock("@/features/year-in-review/lib/api", () => ({
  yearReviewAuth: async () => ({ user: { id: "user-1" }, error: null }),
  parseYear: () => 2026,
}));
vi.mock("@/features/year-in-review/lib/server", () => ({ loadYearReview: mocks.load }));
vi.mock("@/features/year-in-review/lib/recommendationInput", () => ({ recommendationInput: () => ({ input: { books: [], reviews: [] }, sourceHash: "same-hash" }) }));
vi.mock("@/features/year-in-review/lib/recommend", () => ({
  hasFiveGenres: (value: unknown) => Array.isArray(value) && value.length === 5,
  recommendBooks: mocks.recommend,
}));
vi.mock("openai", () => ({ default: class OpenAITestClient {} }));
vi.mock("@supabase/admin", () => ({
  createTypedSupabaseAdminClient: () => {
    const chain = {
      eq: vi.fn(() => chain),
      lt: vi.fn(async () => ({ error: null })),
      then: (resolve: (value: { error: null }) => void) => Promise.resolve({ error: null }).then(resolve),
    };
    return { from: (table: string) => table === "year_in_review_generation_claims"
      ? { delete: () => chain, insert: async () => ({ error: null }) }
      : { upsert: mocks.upsert } };
  },
}));

import { POST } from "../route";

const oldRecommendations = ["인문", "사회", "예술", "과학", "문학"].map((genre) => ({ title: `${genre} 책`, author: "작가", genre, reason: "이전 이유" }));
const newRecommendations = oldRecommendations.map((item) => ({ ...item, title: `새 ${item.title}` }));

function request(regenerate: boolean) {
  return new Request("http://localhost/api/year-in-review/recommendations", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ year: 2026, regenerate }),
  }) as NextRequest;
}

beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  vi.stubEnv("OPENAI_MODEL", "test-model");
  vi.stubEnv("KAKAO_REST_API_KEY", "test-key");
  vi.stubGlobal("crypto", { randomUUID: () => "token-1" });
  mocks.load.mockResolvedValue({
    books: [{ title: "읽은 책" }], reviews: [],
    recommendations: { source_hash: "same-hash", recommendations: oldRecommendations, generation_count: 1 },
  });
  mocks.recommend.mockResolvedValue(newRecommendations);
  mocks.upsert.mockResolvedValue({ error: null });
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("year review recommendation API", () => {
  it("returns cached results for an ordinary duplicate request", async () => {
    const response = await POST(request(false));
    expect(response.status).toBe(200);
    expect((await response.json()).cached).toBe(true);
    expect(mocks.recommend).not.toHaveBeenCalled();
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("regenerates on request and counts the new generation", async () => {
    const response = await POST(request(true));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ cached: false, remaining: 1, recommendations: newRecommendations });
    expect(mocks.recommend).toHaveBeenCalledOnce();
    expect(mocks.recommend.mock.calls[0][2].previouslyRecommended).toEqual(oldRecommendations.map((item) => item.title));
    expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({ generation_count: 2 }), { onConflict: "user_id,year" });
  });

  it("keeps the saved result when regeneration fails", async () => {
    mocks.recommend.mockRejectedValueOnce(new Error("upstream failed"));
    const response = await POST(request(true));
    expect(response.status).toBe(502);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("enforces the yearly limit on regeneration in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    mocks.load.mockResolvedValueOnce({
      books: [{ title: "읽은 책" }], reviews: [],
      recommendations: { source_hash: "same-hash", recommendations: oldRecommendations, generation_count: 3 },
    });
    const response = await POST(request(true));
    expect(response.status).toBe(429);
    expect(mocks.recommend).not.toHaveBeenCalled();
  });
});
