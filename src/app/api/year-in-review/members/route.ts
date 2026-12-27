import { NextRequest, NextResponse } from "next/server";
import { createTypedSupabaseAdminClient } from "@supabase/admin";
import { yearReviewAuth, parseYear } from "@/features/year-in-review/lib/api";
import { loadYearReview } from "@/features/year-in-review/lib/server";

export async function GET(request: NextRequest) {
  const { error } = await yearReviewAuth();
  if (error) return error;
  const year = parseYear(request.nextUrl.searchParams.get("year"));
  if (year === null) return NextResponse.json({ message: "연도가 올바르지 않습니다." }, { status: 400 });
  try {
    const db = createTypedSupabaseAdminClient();
    const users = await db.from("users").select("id, nickname").in("role", ["member", "admin"]).eq("is_deactivated", false).order("nickname");
    if (users.error) throw users.error;
    const items = await Promise.all((users.data ?? []).map(async (user) => {
      const review = await loadYearReview(user.id, year);
      return { userId: user.id, nickname: user.nickname, total: review?.stats.total ?? 0 };
    }));
    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ message: "회원 목록을 불러오지 못했습니다." }, { status: 500 });
  }
}
