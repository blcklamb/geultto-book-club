import type { ManualBook, YearBook } from "../types";
import { kstDate, yearRange } from "./yearRange";

export type ScheduleInput = { id: string; date: string; book_title: string; book_link?: string | null; genre_tag?: string | null };
export type AttendeeInput = { schedule_id: string; user_id: string; actual_attended: boolean | null };
export type ReviewInput = { id: string; schedule_id: string | null; author_id: string | null; content_markdown?: string | null };

export function normalizeBookTitle(title: string) {
  return title.normalize("NFKC").replace(/\([^)]*\)|（[^）]*）/g, "").replace(/\s+/g, "").toLocaleLowerCase();
}

export function collectYearBooks(
  schedules: ScheduleInput[],
  attendees: AttendeeInput[],
  reviews: ReviewInput[],
  manualBooks: ManualBook[],
  userId: string,
  year: number,
): YearBook[] {
  const { start, end } = yearRange(year);
  const attended = new Set(attendees.filter((row) => row.user_id === userId && row.actual_attended).map((row) => row.schedule_id));
  const reviewsBySchedule = new Map<string, string[]>();
  for (const review of reviews) {
    if (review.author_id !== userId || !review.schedule_id) continue;
    reviewsBySchedule.set(review.schedule_id, [...(reviewsBySchedule.get(review.schedule_id) ?? []), review.id]);
  }
  const books = new Map<string, YearBook>();
  for (const schedule of schedules) {
    if (schedule.date < start || schedule.date >= end) continue;
    const reviewIds = reviewsBySchedule.get(schedule.id) ?? [];
    if (!attended.has(schedule.id) && reviewIds.length === 0) continue;
    const key = normalizeBookTitle(schedule.book_title);
    const existing = books.get(key);
    if (existing) {
      existing.reviewIds.push(...reviewIds);
      if (kstDate(schedule.date) < existing.finishedOn) existing.finishedOn = kstDate(schedule.date);
      continue;
    }
    books.set(key, {
      id: schedule.id, source: "club", title: schedule.book_title, author: null,
      genre: schedule.genre_tag ?? null, finishedOn: kstDate(schedule.date), rating: null,
      oneLineReview: null, thumbnailUrl: null, bookUrl: schedule.book_link ?? null,
      manualId: null, reviewIds,
    });
  }
  for (const manual of manualBooks) {
    if (manual.user_id !== userId || !manual.finished_on.startsWith(`${year}-`)) continue;
    const key = normalizeBookTitle(manual.title);
    const existing = books.get(key);
    if (existing) {
      existing.manualId = manual.id;
      existing.author = manual.author;
      existing.genre = manual.genre ?? existing.genre;
      existing.rating = manual.rating;
      existing.oneLineReview = manual.one_line_review;
      existing.thumbnailUrl = manual.thumbnail_url;
      existing.bookUrl = manual.book_url ?? existing.bookUrl;
      continue;
    }
    books.set(key, {
      id: manual.id, source: "manual", title: manual.title, author: manual.author,
      genre: manual.genre, finishedOn: manual.finished_on, rating: manual.rating,
      oneLineReview: manual.one_line_review, thumbnailUrl: manual.thumbnail_url,
      bookUrl: manual.book_url, manualId: manual.id, reviewIds: [],
    });
  }
  return [...books.values()].sort((a, b) => a.finishedOn.localeCompare(b.finishedOn) || a.title.localeCompare(b.title));
}
