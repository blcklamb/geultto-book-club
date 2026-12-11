import "server-only";
import { createTypedSupabaseAdminClient } from "@supabase/admin";
import { collectYearBooks } from "./collectYearBooks";
import { yearStats } from "./yearStats";
import { yearRange } from "./yearRange";

export async function loadYearReview(userId: string, year: number) {
  const db = createTypedSupabaseAdminClient();
  const { start, end } = yearRange(year);
  const [owner, schedules, manual, stored] = await Promise.all([
    db.from("users").select("id, nickname, role, is_deactivated").eq("id", userId).maybeSingle(),
    db.from("schedules").select("id, date, book_title, book_link, genre_tag").gte("date", start).lt("date", end),
    db.from("reading_log_books").select("*").eq("user_id", userId).gte("finished_on", `${year}-01-01`).lte("finished_on", `${year}-12-31`),
    db.from("year_in_review_recommendations").select("*").eq("user_id", userId).eq("year", year).maybeSingle(),
  ]);
  for (const [table, error] of [["users", owner.error], ["schedules", schedules.error], ["reading_log_books", manual.error], ["year_in_review_recommendations", stored.error]] as const) {
    if (error) {
      console.error("Year review query failed", { table, code: error.code, message: error.message });
      throw new Error("결산 데이터를 불러오지 못했습니다.");
    }
  }
  if (!owner.data || owner.data.role === "pending" || owner.data.is_deactivated) return null;
  const scheduleRows = schedules.data ?? [];
  const ids = scheduleRows.map((schedule) => schedule.id);
  const [attendees, reviews] = ids.length ? await Promise.all([
    db.from("schedule_attendees").select("schedule_id, user_id, actual_attended").eq("user_id", userId).in("schedule_id", ids),
    db.from("reviews").select("id, schedule_id, author_id, content_markdown").eq("author_id", userId).in("schedule_id", ids),
  ]) : [{ data: [], error: null }, { data: [], error: null }];
  for (const [table, error] of [["schedule_attendees", attendees.error], ["reviews", reviews.error]] as const) {
    if (error) {
      console.error("Year review query failed", { table, code: error.code, message: error.message });
      throw new Error("참석 기록 또는 독후감을 불러오지 못했습니다.");
    }
  }
  const books = collectYearBooks(scheduleRows, attendees.data ?? [], reviews.data ?? [], manual.data ?? [], userId, year);
  return { user: { id: owner.data.id, nickname: owner.data.nickname }, year, books, stats: yearStats(books), recommendations: stored.data, reviews: reviews.data ?? [] };
}
