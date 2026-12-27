import { NextRequest, NextResponse } from "next/server";
import { yearReviewAuth } from "@/features/year-in-review/lib/api";
import { kakaoBookSearch, KakaoBookSearchError } from "@/features/year-in-review/lib/kakaoBookSearch";

export async function GET(request: NextRequest) {
  const { error } = await yearReviewAuth();
  if (error) return error;
  const query = request.nextUrl.searchParams.get("query") ?? "";
  const page = Number(request.nextUrl.searchParams.get("page") ?? "1");
  if (!query.trim() || query.length > 100 || !Number.isInteger(page) || page < 1 || page > 50) return NextResponse.json({ message: "검색어 또는 페이지가 올바르지 않습니다." }, { status: 400 });
  try { return NextResponse.json(await kakaoBookSearch(query, page)); }
  catch (cause) {
    const status = cause instanceof KakaoBookSearchError && cause.kind === "configuration" ? 503 : 502;
    return NextResponse.json({ message: "책 검색을 사용할 수 없습니다. 직접 입력해 주세요." }, { status });
  }
}
