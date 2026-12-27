"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BookStage, ShelfScene } from "@/features/book-stage/BookStage";
import { BookThumb } from "@/features/book-stage/BookThumb";
import { cn } from "@/lib/utils";
import type { YearBook } from "../types";

const SWIPE_DISTANCE = 40;
const monthOf = (book: YearBook) => Number(book.finishedOn.slice(5, 7));

/** 한 해의 책장. 책등, 이전·다음 버튼, 월 막대가 모두 같은 책을 고른다. */
export function YearShelf({ books, monthly }: { books: YearBook[]; monthly: number[] }) {
  const [selectedId, setSelectedId] = useState(books.at(-1)?.id);
  const swipeStart = useRef<number | null>(null);
  const found = books.findIndex((book) => book.id === selectedId);
  const active = found === -1 ? books.length - 1 : found;
  const book = books[active];
  const stageBooks = useMemo(() => books.map((item) => ({
    id: item.id, title: item.title, author: item.author,
    coverUrl: item.thumbnailUrl ?? item.bookUrl, foot: `${monthOf(item)}월`,
  })), [books]);
  if (!book) return null;

  const select = (index: number) => { if (books[index]) setSelectedId(books[index].id); };
  const highest = Math.max(1, ...monthly);

  return <section aria-label="읽은 순서대로 보는 책장">
    <div
      className="overflow-hidden rounded-lg bg-secondary"
      onPointerDown={(event) => { swipeStart.current = event.clientX; }}
      onPointerUp={(event) => {
        const moved = swipeStart.current === null ? 0 : event.clientX - swipeStart.current;
        swipeStart.current = null;
        if (Math.abs(moved) >= SWIPE_DISTANCE) select(active + (moved < 0 ? 1 : -1));
      }}
      onPointerCancel={() => { swipeStart.current = null; }}
    >
      <BookStage
        className="h-72 sm:h-96"
        fallback={<div className="flex h-72 items-center justify-center sm:h-96"><BookThumb url={book.thumbnailUrl ?? book.bookUrl} className="w-40" /></div>}
      >
        <ShelfScene books={stageBooks} active={active} onSelect={select} />
      </BookStage>
    </div>

    <div className="mt-4 flex items-start justify-between gap-4">
      <div aria-live="polite" className="min-w-0">
        <h2 className="text-xl font-semibold leading-snug">{book.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{[book.author, `${monthOf(book)}월 ${Number(book.finishedOn.slice(8, 10))}일`, book.genre].filter(Boolean).join(" · ")}</p>
        {book.oneLineReview ? <p className="mt-2 max-w-prose text-sm">{book.oneLineReview}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="mr-2 text-sm tabular-nums text-muted-foreground">{active + 1} / {books.length}</span>
        <Button type="button" variant="outline" size="icon" aria-label="이전 책" disabled={active === 0} onClick={() => select(active - 1)}><ChevronLeft aria-hidden="true" /></Button>
        <Button type="button" variant="outline" size="icon" aria-label="다음 책" disabled={active === books.length - 1} onClick={() => select(active + 1)}><ChevronRight aria-hidden="true" /></Button>
      </div>
    </div>

    <div role="group" aria-label="월별 독서 권수" className="mt-8 grid grid-cols-12 gap-1 sm:gap-2">
      {monthly.map((count, index) => {
        const month = index + 1;
        const current = monthOf(book) === month;
        return <button
          key={month}
          type="button"
          aria-label={`${month}월 ${count}권`}
          aria-pressed={current}
          disabled={count === 0}
          onClick={() => select(books.findIndex((item) => monthOf(item) === month))}
          className="group flex h-32 flex-col justify-end rounded-sm text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <span className={cn("text-xs tabular-nums", current ? "font-semibold text-primary" : "text-muted-foreground")}>{count || ""}</span>
          <span
            className={cn("mt-1 w-full rounded-t-sm transition-colors", count === 0 ? "bg-border" : current ? "bg-primary" : "bg-foreground/20 group-hover:bg-foreground/40")}
            style={{ height: count === 0 ? 1 : (count / highest) * 72 }}
          />
          <span className={cn("mt-2 text-xs tabular-nums", current ? "font-semibold text-foreground" : "text-muted-foreground")}>{month}<span className="hidden sm:inline">월</span></span>
        </button>;
      })}
    </div>
  </section>;
}
