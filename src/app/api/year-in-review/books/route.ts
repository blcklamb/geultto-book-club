import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@supabase/server";
import { yearReviewAuth } from "@/features/year-in-review/lib/api";
import { bookInput } from "@/features/year-in-review/lib/bookValidation";

export async function POST(request: NextRequest) {
  const { user, error } = await yearReviewAuth();
  if (error) return error;
  let payload: unknown;
  try { payload = await request.json(); } catch { return NextResponse.json({ message: "본문 형식이 올바르지 않습니다." }, { status: 400 }); }
  const parsed = bookInput.safeParse(payload);
  if (!parsed.success) return NextResponse.json({ message: "책 정보를 확인해 주세요.", errors: parsed.error.flatten() }, { status: 400 });
  const db = await createSupabaseServerClient();
  const result = await db.from("reading_log_books").insert({ ...parsed.data, user_id: user!.id }).select().single();
  if (result.error) return NextResponse.json({ message: "책을 추가하지 못했습니다." }, { status: 500 });
  return NextResponse.json({ book: result.data }, { status: 201 });
}
