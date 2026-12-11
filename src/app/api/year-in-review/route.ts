import { NextRequest, NextResponse } from "next/server";
import { yearReviewAuth, parseYear } from "@/features/year-in-review/lib/api";
import { loadYearReview } from "@/features/year-in-review/lib/server";

export async function GET(request: NextRequest) {
  const { user, error } = await yearReviewAuth();
  if (error) return error;
  const year = parseYear(request.nextUrl.searchParams.get("year"));
  if (year === null) return NextResponse.json({ message: "연도가 올바르지 않습니다." }, { status: 400 });
  const userId = request.nextUrl.searchParams.get("userId") ?? user!.id;
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return NextResponse.json({ message: "회원 ID가 올바르지 않습니다." }, { status: 400 });
  try {
    const result = await loadYearReview(userId, year);
    if (!result) return NextResponse.json({ message: "회원을 찾을 수 없습니다." }, { status: 404 });
    return NextResponse.json({ user: result.user, year: result.year, books: result.books, stats: result.stats, recommendations: result.recommendations });
  } catch {
    return NextResponse.json({ message: "결산을 불러오지 못했습니다." }, { status: 500 });
  }
}
