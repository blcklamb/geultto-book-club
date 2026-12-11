import { describe, expect, it, vi } from "vitest";
import type OpenAI from "openai";
import type { ManualBook } from "../../types";
import { collectYearBooks } from "../collectYearBooks";
import { yearStats } from "../yearStats";
import { kstDate, yearRange } from "../yearRange";
import { recommendationInput } from "../recommendationInput";
import { kakaoBookSearch, KakaoBookSearchError } from "../kakaoBookSearch";
import { hasFiveGenres, recommendBooks } from "../recommend";
import { recommendationError } from "../recommendationError";

const manual: ManualBook = {
  id: "manual-1", user_id: "member-1", title: "작은 책 (부제)", author: "작가", genre: "소설",
  finished_on: "2026-03-12", rating: 5, one_line_review: "좋았어요", isbn: null,
  publisher: null, thumbnail_url: null, book_url: null,
};

describe("year review collection", () => {
  it("uses Seoul year boundaries", () => {
    expect(yearRange(2026)).toEqual({ start: "2025-12-31T15:00:00.000Z", end: "2026-12-31T15:00:00.000Z" });
    expect(kstDate("2026-12-31T14:30:00Z")).toBe("2026-12-31");
    expect(kstDate("2026-12-31T15:10:00Z")).toBe("2027-01-01");
  });

  it("includes attendance or own review, excludes others, and merges manual duplicates", () => {
    const schedules = [
      { id: "one", date: "2026-03-01T02:00:00Z", book_title: "작은 책", genre_tag: "에세이" },
      { id: "two", date: "2026-04-01T02:00:00Z", book_title: "두 번째 책", genre_tag: "인문" },
      { id: "three", date: "2026-05-01T02:00:00Z", book_title: "제외할 책" },
      { id: "next", date: "2026-12-31T15:10:00Z", book_title: "내년 책" },
    ];
    const books = collectYearBooks(schedules,
      [{ schedule_id: "one", user_id: "member-1", actual_attended: true }, { schedule_id: "three", user_id: "other", actual_attended: true }],
      [{ id: "review-1", schedule_id: "two", author_id: "member-1", content_markdown: "감상" }, { id: "review-2", schedule_id: "three", author_id: "other" }],
      [manual, { ...manual, id: "other-book", user_id: "other", title: "남의 책" }], "member-1", 2026);
    expect(books.map((book) => book.title)).toEqual(["작은 책", "두 번째 책"]);
    expect(books[0]).toMatchObject({ source: "club", rating: 5, genre: "소설", manualId: "manual-1" });
    expect(books[1].reviewIds).toEqual(["review-1"]);
    expect(yearStats(books)).toMatchObject({ total: 2, club: 2, manual: 0, averageRating: 5, reviewCount: 1, busiestMonths: [3, 4] });
  });

  it("handles empty statistics and stable hashes", () => {
    expect(yearStats([])).toMatchObject({ total: 0, averageRating: null, busiestMonths: [] });
    const books = collectYearBooks([], [], [], [manual], "member-1", 2026);
    const a = recommendationInput(books, [], 5, 5);
    const b = recommendationInput(books, [], 5, 5);
    expect(a.sourceHash).toBe(b.sourceHash);
    expect(recommendationInput([{ ...books[0], rating: 4 }], [], 5, 5).sourceHash).not.toBe(a.sourceHash);
  });

  it("truncates own review excerpts to the total budget", () => {
    const books = collectYearBooks([{ id: "one", date: "2026-03-01T02:00:00Z", book_title: "작은 책" }], [],
      [{ id: "review-1", schedule_id: "one", author_id: "member-1" }], [], "member-1", 2026);
    const bookBudget = JSON.stringify([{ title: "작은 책", author: null, genre: null, rating: null, oneLineReview: null }]).length;
    const result = recommendationInput(books, [{ id: "review-1", schedule_id: "one", author_id: "member-1", content_markdown: "abcdefghij" }], 8, bookBudget + 5);
    expect(result.input.reviews).toEqual([{ id: "review-1", content: "abcde" }]);
  });
});

describe("book recommendations", () => {
  it("explains exhausted OpenAI credits instead of a generic upstream failure", () => {
    expect(recommendationError({ status: 429, code: "credit_balance_exhausted" })).toMatchObject({ status: 503, message: expect.stringContaining("크레딧") });
    expect(recommendationError({ status: 429, code: "rate_limit_exceeded" })).toMatchObject({ status: 503, message: expect.stringContaining("요청 한도") });
  });
  const item = (title: string, author = "작가") => ({ title, author, reason: "추천 이유" });
  const response = {
    humanities: [item("작은 책"), item("인문서")],
    society: [item("없는 사회서"), item("사회서")],
    arts: [item("예술서"), item("다른 예술서")],
    science: [item("과학서"), item("다른 과학서")],
    literature: [item("문학서"), item("다른 문학서")],
  };

  it("returns exactly one verified, unread book per category", async () => {
    const books = collectYearBooks([], [], [], [manual], "member-1", 2026);
    const client = { responses: { parse: vi.fn().mockResolvedValue({ output_parsed: { recommendations: response } }) } } as unknown as Pick<OpenAI, "responses">;
    const search = vi.fn(async (query: string) => {
      const title = query.replace(/ 작가$/, "");
      return { books: title === "없는 사회서" ? [] : [{ title, authors: ["작가"], publisher: null, isbn: null, thumbnailUrl: null, bookUrl: "https://example.com", publishedOn: null }], hasMore: false };
    });
    const result = await recommendBooks(client, "model", {}, books, search);
    expect(result.map(({ title, genre }) => [title, genre])).toEqual([
      ["인문서", "인문"], ["사회서", "사회"], ["예술서", "예술"], ["과학서", "과학"], ["문학서", "문학"],
    ]);
    expect(hasFiveGenres(result)).toBe(true);
    expect(search).not.toHaveBeenCalledWith("작은 책 작가");
    expect(search).toHaveBeenCalledWith("사회서 작가");
  });
  it("excludes the previous recommendation when generating another set", async () => {
    const client = { responses: { parse: vi.fn().mockResolvedValue({ output_parsed: {
      recommendations: { ...response, humanities: [item("인문서"), item("새 인문서")] },
    } }) } } as unknown as Pick<OpenAI, "responses">;
    const search = vi.fn(async (query: string) => {
      const title = query.replace(/ 작가$/, "");
      return { books: [{ title, authors: ["작가"], publisher: null, isbn: null, thumbnailUrl: null, bookUrl: null, publishedOn: null }], hasMore: false };
    });
    const result = await recommendBooks(client, "model", {}, [], search, ["인문서"]);
    expect(result[0]).toMatchObject({ title: "새 인문서", genre: "인문" });
    expect(search).not.toHaveBeenCalledWith("인문서 작가");
  });
  it("rejects a partial set when a category has no verified book", async () => {
    const client = { responses: { parse: vi.fn().mockResolvedValue({ output_parsed: { recommendations: response } }) } } as unknown as Pick<OpenAI, "responses">;
    const search = vi.fn(async () => ({ books: [], hasMore: false }));
    await expect(recommendBooks(client, "model", {}, [], search)).rejects.toThrow("인문 분야");
    expect(hasFiveGenres([{ genre: "인문" }])).toBe(false);
  });
  it("rejects an unparsed response", async () => {
    const client = { responses: { parse: vi.fn().mockResolvedValue({ output_parsed: null }) } } as unknown as Pick<OpenAI, "responses">;
    await expect(recommendBooks(client, "model", {}, [], vi.fn())).rejects.toThrow("해석");
  });
});

describe("Kakao search", () => {
  it("selects ISBN-13 and maps optional metadata", async () => {
    const fake = (async () => new Response(JSON.stringify({ documents: [{ title: "책", authors: ["가", "나"], publisher: "출판", isbn: "1234567890 1234567890123", thumbnail: "", url: "https://example.com", datetime: "2026-01-01T00:00:00Z" }], meta: { is_end: true } }), { status: 200 })) as typeof fetch;
    const result = await kakaoBookSearch("책", 1, fake, "key");
    expect(result).toMatchObject({ hasMore: false, books: [{ isbn: "1234567890123", authors: ["가", "나"], thumbnailUrl: null }] });
  });
  it("distinguishes rate limits and rejects empty queries", async () => {
    const fake = (async () => new Response("", { status: 429 })) as typeof fetch;
    await expect(kakaoBookSearch("책", 1, fake, "key")).rejects.toMatchObject({ kind: "rate_limit" } satisfies Partial<KakaoBookSearchError>);
    await expect(kakaoBookSearch(" ", 1, fake, "key")).rejects.toThrow("검색어");
  });
});
