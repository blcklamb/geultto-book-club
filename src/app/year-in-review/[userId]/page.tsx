import { notFound } from "next/navigation";
import { ensureRole } from "@/lib/auth";
import { YearReviewView } from "@/features/year-in-review/components/YearReviewView";
import { loadYearReview } from "@/features/year-in-review/lib/server";
import { currentKstYear } from "@/features/year-in-review/lib/yearRange";

export default async function MemberYearReviewPage({ params, searchParams }: { params: Promise<{ userId: string }>; searchParams: Promise<{ year?: string }> }) {
  await ensureRole(["member", "admin"]);
  const { userId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(userId)) notFound();
  const query = await searchParams;
  const year = query.year && /^20\d{2}$/.test(query.year) ? Number(query.year) : currentKstYear();
  const data = await loadYearReview(userId, year);
  if (!data) notFound();
  return <YearReviewView key={`${userId}-${year}`} data={{ user: data.user, year: data.year, books: data.books, stats: data.stats, recommendations: data.recommendations }} own={false} />;
}
