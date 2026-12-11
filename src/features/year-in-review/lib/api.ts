import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { currentKstYear, yearRange } from "./yearRange";

export async function yearReviewAuth() {
  const user = await getSessionUser();
  if (!user) return { user: null, error: NextResponse.json({ message: "로그인이 필요합니다." }, { status: 401 }) };
  if (user.role === "pending" || user.isDeactivated) return { user: null, error: NextResponse.json({ message: "승인된 회원만 이용할 수 있습니다." }, { status: 403 }) };
  return { user, error: null };
}

export function parseYear(value: string | null) {
  const year = value === null ? currentKstYear() : Number(value);
  try { yearRange(year); return year; } catch { return null; }
}
