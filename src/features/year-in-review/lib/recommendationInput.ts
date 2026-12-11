import { createHash } from "node:crypto";
import type { YearBook } from "../types";
import type { ReviewInput } from "./collectYearBooks";

export function recommendationInput(books: YearBook[], reviews: ReviewInput[], perReviewLimit = 1500, totalLimit = 12000) {
  const included = new Set(books.flatMap((book) => book.reviewIds));
  const bookInput = books.map((book) => ({ title: book.title, author: book.author, genre: book.genre, rating: book.rating, oneLineReview: book.oneLineReview }))
    .sort((a, b) => a.title.localeCompare(b.title));
  let remaining = Math.max(0, totalLimit - JSON.stringify(bookInput).length);
  const excerpts = reviews
    .filter((review) => included.has(review.id) && review.content_markdown)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((review) => {
      const content = review.content_markdown!.slice(0, Math.min(perReviewLimit, remaining));
      remaining -= content.length;
      return { id: review.id, content };
    })
    .filter((item) => item.content);
  const input = {
    books: bookInput,
    reviews: excerpts,
  };
  return { input, sourceHash: createHash("sha256").update(JSON.stringify(input)).digest("hex") };
}
