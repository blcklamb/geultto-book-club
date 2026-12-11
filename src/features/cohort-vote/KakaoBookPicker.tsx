"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { BookSearchResult } from "@/features/year-in-review/lib/kakaoBookSearch";

export function KakaoBookPicker({ onSelect }: { onSelect: (book: BookSearchResult) => void }) {
  const [query, setQuery] = useState("");
  const [books, setBooks] = useState<BookSearchResult[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) { setLoading(false); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/year-in-review/book-search?query=${encodeURIComponent(trimmed)}&page=1`, { signal: controller.signal });
        const result = await response.json() as { books?: BookSearchResult[]; hasMore?: boolean; message?: string };
        if (!response.ok) throw new Error("도서 검색을 사용할 수 없습니다. 잠시 후 다시 시도해 주세요.");
        setBooks(result.books ?? []);
        setHasMore(Boolean(result.hasMore));
        setPage(1);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setBooks([]);
          setHasMore(false);
          const message = cause instanceof Error ? cause.message : "책을 검색하지 못했습니다.";
          setError(message);
          toast.error(message, { id: "cohort-book-search" });
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query]);

  async function more() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/year-in-review/book-search?query=${encodeURIComponent(query.trim())}&page=${page + 1}`);
      const result = await response.json() as { books?: BookSearchResult[]; hasMore?: boolean; message?: string };
      if (!response.ok) throw new Error(result.message || "다음 검색 결과를 불러오지 못했습니다.");
      setBooks((current) => [...current, ...(result.books ?? [])]);
      setHasMore(Boolean(result.hasMore));
      setPage((current) => current + 1);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "다음 검색 결과를 불러오지 못했습니다.";
      setError(message);
      toast.error(message, { id: "cohort-book-search" });
    }
    finally { setLoading(false); }
  }

  return <div className="space-y-2">
    <label htmlFor="cohort-book-search" className="text-sm font-medium">도서 검색</label>
    <Input id="cohort-book-search" value={query} maxLength={100} onChange={(event) => {
      setQuery(event.target.value);
      setLoading(Boolean(event.target.value.trim()));
      setBooks([]);
      setHasMore(false);
      setError("");
    }} placeholder="책 제목 또는 저자" autoComplete="off" />
    {loading && <p role="status" className="text-xs text-muted-foreground">책을 찾는 중…</p>}
    {!loading && query.trim() && !error && books.length === 0 && <p className="text-xs text-muted-foreground">검색 결과가 없습니다.</p>}
    {books.length > 0 && <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border border-border p-1" aria-label="도서 검색 결과">
      {books.map((item, index) => <button key={`${item.isbn ?? item.bookUrl ?? item.title}-${index}`} type="button" className="flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => { onSelect(item); setQuery(""); setBooks([]); setHasMore(false); }}>
        {item.thumbnailUrl ? <Image src={item.thumbnailUrl} alt="" width={40} height={56} unoptimized className="h-14 w-10 shrink-0 rounded object-cover" /> : <span className="flex h-14 w-10 shrink-0 items-center justify-center rounded bg-muted text-xs">표지 없음</span>}
        <span className="min-w-0"><span className="block truncate text-sm font-medium">{item.title}</span><span className="block truncate text-xs text-muted-foreground">{item.authors.join(", ") || "저자 미상"}{item.publisher ? ` · ${item.publisher}` : ""}</span></span>
      </button>)}
      {hasMore && <Button type="button" variant="ghost" size="sm" className="w-full" disabled={loading} onClick={more}>검색 결과 더보기</Button>}
    </div>}
  </div>;
}
