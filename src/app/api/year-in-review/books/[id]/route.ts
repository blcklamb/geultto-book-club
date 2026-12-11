import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@supabase/server";
import { yearReviewAuth } from "@/features/year-in-review/lib/api";
import { bookInput } from "@/features/year-in-review/lib/bookValidation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const { user, error } = await yearReviewAuth();
  if (error) return error;
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ message: "책 ID가 올바르지 않습니다." }, { status: 400 });
  let payload: unknown;
  try { payload = await request.json(); } catch { return NextResponse.json({ message: "본문 형식이 올바르지 않습니다." }, { status: 400 }); }
  const parsed = bookInput.partial().safeParse(payload);
  if (!parsed.success || !Object.keys(parsed.data ?? {}).length) return NextResponse.json({ message: "책 정보를 확인해 주세요." }, { status: 400 });
  const db = await createSupabaseServerClient();
  const result = await db.from("reading_log_books").update({ ...parsed.data, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", user!.id).select().maybeSingle();
  if (result.error) return NextResponse.json({ message: "책을 수정하지 못했습니다." }, { status: 500 });
  if (!result.data) return NextResponse.json({ message: "책을 찾을 수 없습니다." }, { status: 404 });
  return NextResponse.json({ book: result.data });
}

export async function DELETE(_request: NextRequest, context: Context) {
  const { user, error } = await yearReviewAuth();
  if (error) return error;
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ message: "책 ID가 올바르지 않습니다." }, { status: 400 });
  const db = await createSupabaseServerClient();
  const result = await db.from("reading_log_books").delete().eq("id", id).eq("user_id", user!.id).select("id").maybeSingle();
  if (result.error) return NextResponse.json({ message: "책을 삭제하지 못했습니다." }, { status: 500 });
  if (!result.data) return NextResponse.json({ message: "책을 찾을 수 없습니다." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
