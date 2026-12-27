"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { BookSearchResult } from "../lib/kakaoBookSearch";
import type { YearBook } from "../types";
import { kstDate } from "../lib/yearRange";

const empty = { title: "", author: "", genre: "", finished_on: kstDate(new Date().toISOString()), rating: "", one_line_review: "", isbn: "", publisher: "", thumbnail_url: "", book_url: "" };

export function ManualBookDialog({ book, onSaved }: { book?: YearBook; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"search" | "details">("search");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(book ? {
      title: book.title, author: book.author ?? "", genre: book.genre ?? "", finished_on: book.finishedOn,
      rating: book.rating?.toString() ?? "", one_line_review: book.oneLineReview ?? "",
      isbn: "", publisher: "", thumbnail_url: book.thumbnailUrl ?? "", book_url: book.bookUrl ?? "",
    } : empty);
    setStep(book ? "details" : "search");
    setQuery(""); setResults([]); setError(""); setSearchError(false); setPage(1);
  }, [open, book]);

  useEffect(() => {
    if (!open || step !== "search" || !query.trim()) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/year-in-review/book-search?query=${encodeURIComponent(query)}&page=1`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json() as { books: BookSearchResult[]; hasMore: boolean };
        setResults(data.books); setHasMore(data.hasMore); setPage(1); setSearchError(false);
      } catch { if (!controller.signal.aborted) { setSearchError(true); setResults([]); } }
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, step, query]);

  async function more() {
    try {
      const response = await fetch(`/api/year-in-review/book-search?query=${encodeURIComponent(query)}&page=${page + 1}`);
      if (!response.ok) throw new Error();
      const data = await response.json() as { books: BookSearchResult[]; hasMore: boolean };
      setResults((old) => [...old, ...data.books]); setHasMore(data.hasMore); setPage((old) => old + 1);
    } catch { setSearchError(true); }
  }

  function choose(result: BookSearchResult) {
    setForm((old) => ({ ...old, title: result.title, author: result.authors.join(", "), isbn: result.isbn ?? "", publisher: result.publisher ?? "", thumbnail_url: result.thumbnailUrl ?? "", book_url: result.bookUrl ?? "" }));
    setStep("details");
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form.title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(form.finished_on) || form.one_line_review.length > 200) { setError("제목, 완독일, 한줄평을 확인해 주세요."); return; }
    setBusy(true); setError("");
    try {
      // 수정 화면은 ISBN과 출판사를 불러오지 않으므로, 저장된 값을 지우지 않게 요청에서 뺀다.
      const response = await fetch(book?.manualId ? `/api/year-in-review/books/${book.manualId}` : "/api/year-in-review/books", {
        method: book?.manualId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, author: form.author || null, genre: form.genre || null, rating: form.rating ? Number(form.rating) : null, one_line_review: form.one_line_review || null, isbn: book?.manualId ? undefined : form.isbn || null, publisher: book?.manualId ? undefined : form.publisher || null, thumbnail_url: form.thumbnail_url || null, book_url: form.book_url || null }),
      });
      if (!response.ok) throw new Error();
      setOpen(false); onSaved();
    } catch { setError("책을 저장하지 못했습니다. 입력 내용을 확인해 주세요."); }
    finally { setBusy(false); }
  }

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button variant={book ? "outline" : "default"} size={book ? "sm" : "default"}>{book ? "수정" : "읽은 책 추가"}</Button></DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>{book ? "책 기록 수정" : "읽은 책 추가"}</DialogTitle><DialogDescription>검색에서 선택하거나 직접 입력해 올해 읽은 책을 기록하세요.</DialogDescription></DialogHeader>
      {step === "search" ? <div className="space-y-4">
        <label className="block text-sm font-medium">책 검색<Input className="mt-2" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="제목 또는 저자" /></label>
        {searchError ? <p role="alert" className="text-sm text-destructive">검색을 사용할 수 없습니다. 직접 입력해 주세요.</p> : null}
        <div className="max-h-72 space-y-2 overflow-y-auto" aria-live="polite">{results.map((result, index) => <button key={`${result.isbn}-${index}`} type="button" onClick={() => choose(result)} className="flex w-full items-center gap-3 rounded-md border border-border p-2 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
          {result.thumbnailUrl ? (
            // Kakao CDN images are shown at their original small thumbnail size.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={result.thumbnailUrl} alt="" className="h-14 w-10 object-cover" />
          ) : <span className="flex h-14 w-10 items-center justify-center bg-muted text-xs">책</span>}
          <span className="min-w-0"><strong className="block truncate text-sm">{result.title}</strong><span className="block truncate text-xs text-muted-foreground">{result.authors.join(", ")} · {result.publisher}</span></span>
        </button>)}</div>
        {hasMore ? <Button type="button" variant="outline" onClick={more}>더보기</Button> : null}
        <Button type="button" variant="ghost" onClick={() => setStep("details")}>직접 입력</Button>
      </div> : <form onSubmit={save} className="space-y-3">
        {book ? null : <Button type="button" variant="ghost" size="sm" onClick={() => setStep("search")}>← 검색으로 돌아가기</Button>}
        <label className="block text-sm font-medium">제목 *<Input className="mt-1" required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <label className="block text-sm font-medium">저자<Input className="mt-1" value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} /></label>
        <label className="block text-sm font-medium">장르<Input className="mt-1" value={form.genre} onChange={(e) => setForm({ ...form, genre: e.target.value })} /></label>
        <label className="block text-sm font-medium">완독일 *<Input className="mt-1" type="date" required value={form.finished_on} onChange={(e) => setForm({ ...form, finished_on: e.target.value })} /></label>
        <label className="block text-sm font-medium">별점<select className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })}><option value="">선택 안 함</option>{[1,2,3,4,5].map((value) => <option key={value} value={value}>{value}점</option>)}</select></label>
        <label className="block text-sm font-medium">한줄평<Input className="mt-1" maxLength={200} value={form.one_line_review} onChange={(e) => setForm({ ...form, one_line_review: e.target.value })} /></label>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <div className="flex justify-end"><Button disabled={busy} type="submit">{busy ? "저장 중…" : "저장"}</Button></div>
      </form>}
    </DialogContent>
  </Dialog>;
}
