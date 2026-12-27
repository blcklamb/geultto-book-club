import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import type { Json } from "@supabase/types";
import { createTypedSupabaseAdminClient } from "@supabase/admin";
import { yearReviewAuth, parseYear } from "@/features/year-in-review/lib/api";
import { loadYearReview } from "@/features/year-in-review/lib/server";
import { recommendationInput } from "@/features/year-in-review/lib/recommendationInput";
import { hasFiveGenres, recommendBooks } from "@/features/year-in-review/lib/recommend";
import { recommendationError } from "@/features/year-in-review/lib/recommendationError";

export async function POST(request: NextRequest) {
  const { user, error } = await yearReviewAuth();
  if (error) return error;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ message: "본문 형식이 올바르지 않습니다." }, { status: 400 }); }
  const year = parseYear(typeof body === "object" && body !== null && "year" in body ? String(body.year) : null);
  if (year === null) return NextResponse.json({ message: "연도가 올바르지 않습니다." }, { status: 400 });
  const regenerate = typeof body === "object" && body !== null && "regenerate" in body && body.regenerate === true;
  const db = createTypedSupabaseAdminClient();
  const token = crypto.randomUUID();
  try {
    // A crashed request can leave a claim; API and search timeouts finish within two minutes.
    await db.from("year_in_review_generation_claims").delete().eq("user_id", user!.id).eq("year", year)
      .lt("claimed_at", new Date(Date.now() - 2 * 60_000).toISOString());
    const claim = await db.from("year_in_review_generation_claims").insert({ user_id: user!.id, year, token });
    if (claim.error) return NextResponse.json({ message: claim.error.code === "23505" ? "추천을 생성 중입니다. 잠시 후 다시 시도해 주세요." : "추천 요청을 시작하지 못했습니다." }, { status: claim.error.code === "23505" ? 409 : 500 });
    try {
    const review = await loadYearReview(user!.id, year);
    if (!review) return NextResponse.json({ message: "회원을 찾을 수 없습니다." }, { status: 404 });
    if (review.books.length === 0) return NextResponse.json({ message: "읽은 책을 먼저 추가해 주세요." }, { status: 400 });
    const { input, sourceHash } = recommendationInput(review.books, review.reviews);
    const previous = review.recommendations;
    const limit = Math.max(1, Number(process.env.YEAR_IN_REVIEW_RECOMMENDATION_LIMIT) || 3);
    const replacesOldFormat = Boolean(previous && !hasFiveGenres(previous.recommendations));
    if (!regenerate && previous?.source_hash === sourceHash && !replacesOldFormat) return NextResponse.json({ recommendations: previous.recommendations, remaining: Math.max(0, limit - previous.generation_count), cached: true });
    if (process.env.NODE_ENV === "production" && !replacesOldFormat && (previous?.generation_count ?? 0) >= limit) return NextResponse.json({ message: "올해 추천 생성 횟수를 모두 사용했습니다." }, { status: 429 });
    if (!process.env.OPENAI_API_KEY || !process.env.OPENAI_MODEL || !process.env.KAKAO_REST_API_KEY) return NextResponse.json({ message: "추천 서비스 설정이 필요합니다." }, { status: 503 });
    let recommendations;
    try {
      const previousTitles = regenerate && hasFiveGenres(previous?.recommendations)
        ? previous.recommendations.map((book) => book.title)
        : [];
      recommendations = await recommendBooks(
        new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 45_000, maxRetries: 0 }),
        process.env.OPENAI_MODEL,
        { ...input, previouslyRecommended: previousTitles },
        review.books,
        undefined,
        previousTitles,
      );
    } catch (cause) {
      const error = cause && typeof cause === "object" ? cause as { code?: unknown; status?: unknown; name?: unknown } : null;
      console.error("Year review recommendation failed", { code: error?.code, status: error?.status, name: error?.name });
      const failure = recommendationError(cause);
      return NextResponse.json({ message: failure.message }, { status: failure.status });
    }
    const count = (previous?.generation_count ?? 0) + (replacesOldFormat ? 0 : 1);
    const saved = await db.from("year_in_review_recommendations").upsert({
      user_id: user!.id, year, recommendations: recommendations as unknown as Json,
      source_hash: sourceHash, model: process.env.OPENAI_MODEL,
      generation_count: count, generated_at: new Date().toISOString(),
    }, { onConflict: "user_id,year" });
    if (saved.error) return NextResponse.json({ message: "추천을 저장하지 못했습니다." }, { status: 500 });
    return NextResponse.json({ recommendations, remaining: Math.max(0, limit - count), cached: false });
    } finally {
      const released = await db.from("year_in_review_generation_claims").delete().eq("user_id", user!.id).eq("year", year).eq("token", token);
      if (released.error) console.error("Failed to release year review generation claim", released.error);
    }
  } catch {
    return NextResponse.json({ message: "추천 요청을 처리하지 못했습니다." }, { status: 500 });
  }
}
