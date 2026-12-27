import type { YearBook } from "../types";

export function yearStats(books: YearBook[]) {
  const monthly = Array(12).fill(0) as number[];
  const genres: Record<string, number> = {};
  const rated = books.filter((book) => book.rating !== null);
  for (const book of books) {
    monthly[Number(book.finishedOn.slice(5, 7)) - 1] += 1;
    const genre = book.genre?.trim() || "미분류";
    genres[genre] = (genres[genre] ?? 0) + 1;
  }
  const maximum = Math.max(0, ...monthly);
  return {
    total: books.length,
    club: books.filter((book) => book.source === "club").length,
    manual: books.filter((book) => book.source === "manual").length,
    monthly,
    genres,
    averageRating: rated.length ? rated.reduce((sum, book) => sum + book.rating!, 0) / rated.length : null,
    topRated: rated.length ? rated.reduce((best, book) => book.rating! > best.rating! ? book : best) : null,
    reviewCount: books.reduce((sum, book) => sum + book.reviewIds.length, 0),
    busiestMonths: maximum ? monthly.flatMap((count, index) => count === maximum ? [index + 1] : []) : [],
  };
}
