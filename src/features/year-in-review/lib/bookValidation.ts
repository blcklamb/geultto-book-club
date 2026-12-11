import { z } from "zod";

export const bookInput = z.object({
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().max(200).nullable().optional(),
  genre: z.string().trim().max(100).nullable().optional(),
  finished_on: z.iso.date(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  one_line_review: z.string().max(200).nullable().optional(),
  isbn: z.string().max(30).nullable().optional(),
  publisher: z.string().max(200).nullable().optional(),
  thumbnail_url: z.url().nullable().optional(),
  book_url: z.url().nullable().optional(),
});
