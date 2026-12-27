"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BookThumb } from "@/features/book-stage/BookThumb";
import { cn } from "@/lib/utils";
import type { Json } from "@supabase/types";
import type { Recommendation, YearBook } from "../types";
import { ManualBookDialog } from "./ManualBookDialog";
import { YearShelf } from "./YearShelf";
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
    const id = `cohort-cart-${item.title}-${item.author}`;
    toast.loading("후보에 담는 중…", { id });
    try {
      const response = await fetch("/api/cohort-vote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "cart", title: item.title, author: item.author, thumbnailUrl: item.thumbnailUrl, bookUrl: item.bookUrl }) });
      const result = await response.json();
      if (response.ok) toast.success(`『${item.title}』을(를) 6기 발제 후보에 담았습니다.`, { id });
      else toast.error(result.message ?? "후보에 담지 못했습니다.", { id });
    } catch { toast.error("후보에 담지 못했습니다. 잠시 후 다시 시도해 주세요.", { id }); }
  }

  const yearHref = (year: number) => own ? `/year-in-review?year=${year}` : `/year-in-review/${data.user.id}?year=${year}`;
  const genres = Object.entries(data.stats.genres).sort((a, b) => b[1] - a[1]);
  const otherMembers = members?.filter((item) => item.userId !== data.user.id);
  const linkClass = "rounded-sm text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const yearLinkClass = "flex items-center gap-1 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return <main className="mx-auto max-w-6xl px-6 py-8 sm:py-12">
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-6">
      <div>
        <nav aria-label="결산 연도" className="flex items-center gap-4 text-sm tabular-nums">
          <Link href={yearHref(data.year - 1)} className={yearLinkClass}><ChevronLeft className="size-4" aria-hidden="true" />{data.year - 1}년</Link>
          <span aria-current="page" className="font-semibold">{data.year}년</span>
          <Link href={yearHref(data.year + 1)} className={yearLinkClass}>{data.year + 1}년<ChevronRight className="size-4" aria-hidden="true" /></Link>
        </nav>
        <h1 className="mt-4 text-balance text-3xl font-semibold tracking-tight sm:text-5xl">{data.user.nickname}의 독서 결산</h1>
      </div>
      <div className="flex gap-2">{own ? <ManualBookDialog onSaved={() => router.refresh()} /> : null}<Button variant="outline" disabled={exporting} onClick={() => exportReview(data.year, data.user.nickname, data.books)}>{exporting ? "저장 중…" : "PNG 저장"}</Button></div>
      {exportError ? <p role="alert" className="w-full text-sm text-destructive">{exportError}</p> : null}
    </header>

    {data.books.length > 0 ? <div className="mt-8"><YearShelf books={data.books} monthly={data.stats.monthly} /></div> : null}

    <section aria-label="독서 요약" className="mt-12 grid gap-8 border-t border-border pt-8 md:grid-cols-2 md:gap-16">
      <div>
        <p className="text-sm text-muted-foreground">올해 읽은 책</p>
        <p className="mt-1 text-6xl font-semibold leading-none tracking-tight">{data.stats.total}<span className="ml-1 text-xl tracking-normal">권</span></p>
        <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-4 text-sm">
          {[["모임 책", `${data.stats.club}권`], ["개인 독서", `${data.stats.manual}권`], ["독후감", `${data.stats.reviewCount}편`], ["평균 별점", data.stats.averageRating?.toFixed(1) ?? "—"]].map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd></div>)}
        </dl>
      </div>
      <div>
        <h2 className="text-sm text-muted-foreground">읽은 장르</h2>
        {genres.length ? <ul className="mt-3 space-y-3">{genres.map(([genre, count]) => <li key={genre} className="grid grid-cols-[6rem_1fr_auto] items-center gap-4 text-sm">
          <span className="truncate" title={genre}>{genre}</span>
          <span aria-hidden="true" className="h-2 rounded-sm bg-foreground/20" style={{ width: `${(count / genres[0][1]) * 100}%` }} />
          <span className="font-semibold tabular-nums">{count}권</span>
        </li>)}</ul> : <p className="mt-3 text-sm text-muted-foreground">아직 기록이 없습니다.</p>}
      </div>
    </section>

    <section className="mt-12 border-t border-border pt-8">
      <h2 className="text-xl font-semibold">올해의 기록</h2>
      {data.books.length === 0 ? <p className="mt-4 rounded-md bg-muted p-6 text-sm text-muted-foreground">아직 읽은 책이 없습니다. 모임 참석 기록과 독후감이 자동으로 모입니다.</p> : <div className="mt-2 divide-y divide-border">{data.books.map((book) => <article key={book.id} className="flex gap-4 py-6 sm:gap-6">
        <BookThumb url={book.thumbnailUrl ?? book.bookUrl} />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{book.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{[book.author, book.genre ?? "미분류", book.source === "club" ? "모임 책" : "개인 독서"].filter(Boolean).join(" · ")}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm tabular-nums text-muted-foreground"><time dateTime={book.finishedOn}>{book.finishedOn.replaceAll("-", ".")}</time>{book.rating ? <span className="flex items-center gap-1 text-foreground" aria-label={`별점 ${book.rating}점`}><Star className="size-3.5 fill-current" aria-hidden="true" />{book.rating}</span> : null}</p>
          {book.oneLineReview ? <p className="mt-3 max-w-prose text-sm">{book.oneLineReview}</p> : null}
          {book.reviewIds.length || book.bookUrl ? <div className="mt-3 flex flex-wrap gap-4 text-sm">{book.reviewIds.map((id) => <Link key={id} href={`/reviews/${id}`} className={linkClass}>독후감 보기</Link>)}{book.bookUrl ? <a href={book.bookUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>책 정보</a> : null}</div> : null}
        </div>
        {own && book.manualId ? <div className="flex shrink-0 flex-col gap-2 sm:flex-row"><ManualBookDialog book={book} onSaved={() => router.refresh()} /><Button size="sm" variant="ghost" onClick={() => remove(book)}>삭제</Button></div> : null}
      </article>)}</div>}
      {message ? <p role="alert" className="mt-3 text-sm text-destructive">{message}</p> : null}
    </section>

    <section className="mt-12 border-t border-border pt-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">다음 책을 위한 추천</h2>
          <p className="mt-2 text-sm text-muted-foreground">인문 · 사회 · 예술 · 과학 · 문학, 분야별 한 권씩 추천합니다.</p>
          <p className="mt-1 text-sm text-muted-foreground">{own ? "추천 생성 시 읽은 책과 독후감 내용이 OpenAI로 전송됩니다." : "회원이 받은 추천 도서입니다."}</p>
        </div>
        {own ? <div className="sm:text-right"><Button onClick={generate} disabled={busy || data.books.length === 0 || remaining === 0}>{busy ? "추천 중…" : hasRecommendations ? "다시 추천 받기" : "추천 받기"}</Button>{busy ? <p role="status" aria-live="polite" className="mt-2 text-sm text-primary">{recommendationLoadingMessages[loadingMessageIndex]}</p> : <p className="mt-2 text-xs text-muted-foreground">남은 생성 횟수 {remaining}회</p>}</div> : null}
      </div>
      {recommendations?.length ? <div className={cn("mt-6 divide-y divide-border border-y border-border transition-opacity", busy && "opacity-50")}>{recommendations.map((item, index) => <article key={`${item.title}-${index}`} className="grid grid-cols-[4rem_1fr] gap-x-4 gap-y-3 py-6 sm:grid-cols-[5rem_14rem_1fr] sm:gap-x-8">
        <BookThumb url={item.thumbnailUrl} className="sm:w-20" />
        <div className="min-w-0"><p className="text-sm text-primary">{item.genre}</p><h3 className="mt-1 font-semibold">{item.title}</h3><p className="mt-1 text-sm text-muted-foreground">{item.author}</p></div>
        <div className="col-span-2 sm:col-span-1">
          <p className="max-w-prose text-sm leading-relaxed">{item.reason}</p>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">{own ? <button type="button" className={cn(linkClass, "font-semibold")} onClick={() => addRecommendationToCart(item)}>6기 발제 후보에 담기</button> : null}{item.bookUrl ? <a href={item.bookUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>책 정보</a> : null}</div>
        </div>
      </article>)}</div> : <p className="mt-6 text-sm text-muted-foreground">아직 추천 도서가 없습니다.</p>}
    </section>

    {otherMembers?.length ? <section className="mt-12 border-t border-border pt-8">
      <h2 className="text-xl font-semibold">다른 회원의 책장</h2>
      <ul className="mt-4 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">{otherMembers.map((item) => <li key={item.userId} className="border-b border-border">
        <Link href={`/year-in-review/${item.userId}?year=${data.year}`} className="group flex items-center justify-between gap-4 rounded-sm py-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="truncate font-semibold group-hover:text-primary">{item.nickname}</span>
          <span className="flex shrink-0 items-center gap-1 tabular-nums text-muted-foreground">{item.total}권<ChevronRight className="size-4" aria-hidden="true" /></span>
        </Link>
      </li>)}</ul>
    </section> : null}
  </main>;
}
