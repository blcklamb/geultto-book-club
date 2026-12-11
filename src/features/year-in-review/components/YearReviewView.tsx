"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Json } from "@supabase/types";
import type { Recommendation, YearBook } from "../types";
import { ManualBookDialog } from "./ManualBookDialog";
import { useYearReviewExport } from "../hooks/useYearReviewExport";
import { yearStats } from "../lib/yearStats";

type Data = {
  user: { id: string; nickname: string }; year: number; books: YearBook[];
  stats: ReturnType<typeof yearStats>;
  recommendations: { recommendations: Json; generation_count: number } | null;
};
type Member = { userId: string; nickname: string; total: number };

const recommendationLoadingMessages = [
  "책 목록 살피는 중... 📚",
  "독후감 읽는 중... 🔍",
  "독서 취향 파악 중... 🤔",
  "책장 속 숨은 취향 찾는 중... 🕵️",
  "다음 책과의 첫 만남 준비 중... ✨",
  "딱 맞는 한 권 고르는 중... 📖",
];

function nextLoadingMessage(current: number) {
  const next = Math.floor(Math.random() * (recommendationLoadingMessages.length - 1));
  return next >= current ? next + 1 : next;
}

export function YearReviewView({ data, members, own, limit = 3 }: { data: Data; members?: Member[]; own: boolean; limit?: number }) {
  const router = useRouter();
  const { exportReview, exporting, error: exportError } = useYearReviewExport();
  const [recommendations, setRecommendations] = useState(data.recommendations?.recommendations as Recommendation[] | undefined);
  const hasRecommendations = Boolean(recommendations?.length);
  const [remaining, setRemaining] = useState(Math.max(0, limit - (data.recommendations?.generation_count ?? 0)));
  const [busy, setBusy] = useState(false);
  const [loadingMessageIndex, setLoadingMessageIndex] = useState(0);
  const [message, setMessage] = useState("");
  const [cartMessage, setCartMessage] = useState("");

  useEffect(() => {
    if (!busy) return;
    const timer = window.setInterval(() => {
      setLoadingMessageIndex(nextLoadingMessage);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [busy]);

  async function remove(book: YearBook) {
    if (!book.manualId || !window.confirm(`「${book.title}」 기록을 삭제할까요?`)) return;
    const response = await fetch(`/api/year-in-review/books/${book.manualId}`, { method: "DELETE" });
    if (response.ok) router.refresh(); else setMessage("책을 삭제하지 못했습니다.");
  }
  async function generate() {
    setLoadingMessageIndex(Math.floor(Math.random() * recommendationLoadingMessages.length));
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/year-in-review/recommendations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ year: data.year, regenerate: hasRecommendations }) });
      const result = await response.json();
      if (!response.ok) { setMessage(result.message ?? "추천을 생성하지 못했습니다."); return; }
      setRecommendations(result.recommendations); setRemaining(result.remaining); router.refresh();
    } catch { setMessage("추천 요청에 실패했습니다."); }
    finally { setBusy(false); }
  }
  async function addRecommendationToCart(item: Recommendation) {
    setCartMessage("");
    try {
      const response = await fetch("/api/cohort-vote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "cart", title: item.title, author: item.author, thumbnailUrl: item.thumbnailUrl, bookUrl: item.bookUrl }) });
      const result = await response.json();
      setCartMessage(response.ok ? `「${item.title}」을 6기 발제 후보에 담았습니다.` : result.message ?? "후보에 담지 못했습니다.");
    } catch { setCartMessage("후보에 담지 못했습니다."); }
  }

  return <main className="mx-auto max-w-5xl space-y-12 px-4 py-10 sm:px-8">
    <header className="space-y-5 border-b border-border pb-8">
      <p className="text-sm font-semibold text-primary">글또 북클럽 · {data.year} YEAR IN BOOKS</p>
      <nav aria-label="결산 연도" className="flex gap-3 text-sm"><Link href={own ? `/year-in-review?year=${data.year - 1}` : `/year-in-review/${data.user.id}?year=${data.year - 1}`} className="text-muted-foreground hover:text-primary">← {data.year - 1}년</Link><span className="font-semibold">{data.year}년</span><Link href={own ? `/year-in-review?year=${data.year + 1}` : `/year-in-review/${data.user.id}?year=${data.year + 1}`} className="text-muted-foreground hover:text-primary">{data.year + 1}년 →</Link></nav>
      <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{data.user.nickname}의 독서 결산</h1><p className="mt-3 text-muted-foreground">한 해를 채운 책과 이야기를 돌아보세요.</p></div>
      <div className="flex gap-2">{own ? <ManualBookDialog onSaved={() => router.refresh()} /> : null}<Button variant="outline" disabled={exporting} onClick={() => exportReview(data.year, data.user.nickname, data.books)}>{exporting ? "저장 중…" : "PNG 저장"}</Button></div></div>
      {exportError ? <p role="alert" className="text-sm text-destructive">{exportError}</p> : null}
    </header>

    <section aria-label="독서 요약" className="grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-4">
      <div className="col-span-2"><p className="text-xs font-semibold text-muted-foreground">올해 읽은 책</p><p className="mt-1 text-6xl font-bold tabular-nums text-primary">{data.stats.total}<span className="ml-2 text-xl font-medium text-foreground">권</span></p></div>
      <div><p className="text-xs font-semibold text-muted-foreground">모임 책</p><p className="mt-2 text-2xl font-semibold tabular-nums">{data.stats.club}권</p></div>
      <div><p className="text-xs font-semibold text-muted-foreground">개인 독서</p><p className="mt-2 text-2xl font-semibold tabular-nums">{data.stats.manual}권</p><p className="text-xs text-muted-foreground">평균 별점 {data.stats.averageRating?.toFixed(1) ?? "—"}</p></div>
    </section>

    <section className="grid gap-8 border-t border-border pt-8 md:grid-cols-[2fr_1fr]">
      <div><h2 className="text-xl font-semibold">월별 독서</h2><div className="mt-5 grid h-44 grid-cols-12 items-end gap-1.5" aria-label="월별 독서 권수">{data.stats.monthly.map((count, index) => <div key={index} className="flex h-full flex-col items-center justify-end gap-2"><span className="text-xs tabular-nums text-muted-foreground">{count || ""}</span><div className="w-full rounded-t-sm bg-primary/80" style={{ height: `${Math.max(4, count / Math.max(1, ...data.stats.monthly) * 108)}px` }} title={`${index + 1}월 ${count}권`} /><span className="text-[10px] text-muted-foreground">{index + 1}</span></div>)}</div></div>
      <div><h2 className="text-xl font-semibold">읽은 장르</h2><div className="mt-5 space-y-3">{Object.entries(data.stats.genres).sort((a,b) => b[1]-a[1]).map(([genre, count]) => <div key={genre} className="flex justify-between border-b border-border pb-2 text-sm"><span>{genre}</span><strong>{count}권</strong></div>)}{data.books.length === 0 ? <p className="text-sm text-muted-foreground">아직 기록이 없습니다.</p> : null}</div></div>
    </section>

    <section className="border-t border-border pt-8"><div className="flex items-baseline justify-between"><h2 className="text-xl font-semibold">올해의 책장</h2><span className="text-xs text-muted-foreground">독후감 {data.stats.reviewCount}편</span></div>
      {data.books.length === 0 ? <p className="mt-5 rounded-md bg-muted p-6 text-sm text-muted-foreground">아직 읽은 책이 없습니다. 모임 참석 기록과 독후감이 자동으로 모입니다.</p> : <div className="mt-4 divide-y divide-border">{data.books.map((book) => <article key={book.id} className="flex gap-4 py-4">
        {book.thumbnailUrl ? (
          // Kakao thumbnails are already small CDN assets.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={book.thumbnailUrl} alt="" className="h-20 w-14 shrink-0 object-cover" loading="lazy" />
        ) : <div className="flex h-20 w-14 shrink-0 items-center justify-center bg-muted text-xs text-muted-foreground">책</div>}
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{book.title}</h3><span className="rounded-sm bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary">{book.source === "club" ? "모임" : "개인"}</span></div><p className="mt-1 text-xs text-muted-foreground">{book.author ? `${book.author} · ` : ""}{book.finishedOn} · {book.genre ?? "미분류"}{book.rating ? ` · ★ ${book.rating}` : ""}</p>{book.oneLineReview ? <p className="mt-2 text-sm">{book.oneLineReview}</p> : null}<div className="mt-2 flex gap-3 text-xs">{book.reviewIds.map((id) => <Link key={id} href={`/reviews/${id}`} className="text-primary underline-offset-2 hover:underline">독후감 보기</Link>)}{book.bookUrl ? <a href={book.bookUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-2 hover:underline">책 정보</a> : null}</div></div>
        {own && book.manualId ? <div className="flex shrink-0 flex-col gap-2"><ManualBookDialog book={book} onSaved={() => router.refresh()} /><Button size="sm" variant="ghost" onClick={() => remove(book)}>삭제</Button></div> : null}
      </article>)}</div>}
      {message ? <p role="alert" className="mt-3 text-sm text-destructive">{message}</p> : null}
    </section>

    <section className="border-t border-border pt-8"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-xl font-semibold">다음 책을 위한 추천</h2><p className="mt-2 text-sm text-muted-foreground">인문 · 사회 · 예술 · 과학 · 문학, 분야별 한 권씩 추천합니다.</p><p className="mt-1 text-sm text-muted-foreground">{own ? "추천 생성 시 읽은 책과 독후감 내용이 OpenAI로 전송됩니다." : "회원이 받은 추천 도서입니다."}</p></div>{own ? <div className="text-right"><Button onClick={generate} disabled={busy || data.books.length === 0 || remaining === 0}>{busy ? "추천 중…" : hasRecommendations ? "다시 추천 받기" : "추천 받기"}</Button>{busy ? <p role="status" aria-live="polite" className="mt-2 max-w-56 text-sm text-primary">{recommendationLoadingMessages[loadingMessageIndex]}</p> : <p className="mt-1 text-xs text-muted-foreground">남은 생성 횟수 {remaining}회</p>}</div> : null}</div>
      {recommendations?.length ? <div className="mt-5 grid gap-3 sm:grid-cols-2">{recommendations.map((item, index) => <article key={`${item.title}-${index}`} className="rounded-md border border-border bg-card p-4"><p className="font-semibold">{item.title}</p><p className="mt-1 text-xs text-muted-foreground">{item.author} · {item.genre}</p><p className="mt-3 text-sm leading-relaxed">{item.reason}</p><div className="mt-3 flex items-center gap-3">{item.bookUrl ? <a href={item.bookUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline-offset-2 hover:underline">책 정보</a> : null}{own ? <button type="button" className="text-xs font-semibold text-primary underline-offset-2 hover:underline" onClick={() => addRecommendationToCart(item)}>6기 발제 후보에 담기</button> : null}</div></article>)}</div> : <p className="mt-5 text-sm text-muted-foreground">아직 추천 도서가 없습니다.</p>}
      {cartMessage ? <p role="status" className="mt-3 text-sm text-primary">{cartMessage}</p> : null}
    </section>

    {members ? <section className="border-t border-border pt-8"><h2 className="text-xl font-semibold">다른 회원의 책장</h2><div className="mt-4 grid gap-2 sm:grid-cols-2">{members.filter((item) => item.userId !== data.user.id).map((item) => <Link key={item.userId} href={`/year-in-review/${item.userId}?year=${data.year}`} className="flex justify-between rounded-md border border-border bg-card px-4 py-3 text-sm hover:bg-muted"><span className="font-medium">{item.nickname}</span><span className="tabular-nums text-muted-foreground">{item.total}권 →</span></Link>)}</div></section> : null}
  </main>;
}
