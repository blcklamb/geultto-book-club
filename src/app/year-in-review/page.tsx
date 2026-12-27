import { ensureRole } from "@/lib/auth";
import { createTypedSupabaseAdminClient } from "@supabase/admin";
import { YearReviewView } from "@/features/year-in-review/components/YearReviewView";
import { loadYearReview } from "@/features/year-in-review/lib/server";
import { currentKstYear } from "@/features/year-in-review/lib/yearRange";

export default async function YearInReviewPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const user = await ensureRole(["member", "admin"]);
  const query = await searchParams;
  const year = query.year && /^20\d{2}$/.test(query.year) ? Number(query.year) : currentKstYear();
  const data = await loadYearReview(user.id, year);
  if (!data) return null;
  const db = createTypedSupabaseAdminClient();
  const users = await db.from("users").select("id, nickname").in("role", ["member", "admin"]).eq("is_deactivated", false).order("nickname");
  const members = await Promise.all((users.data ?? []).map(async (item) => ({
    userId: item.id, nickname: item.nickname, total: (await loadYearReview(item.id, year))?.stats.total ?? 0,
  })));
  return <YearReviewView key={`${user.id}-${year}`} data={{ user: data.user, year: data.year, books: data.books, stats: data.stats, recommendations: data.recommendations }} members={members} own limit={Math.max(1, Number(process.env.YEAR_IN_REVIEW_RECOMMENDATION_LIMIT) || 3)} />;
}
