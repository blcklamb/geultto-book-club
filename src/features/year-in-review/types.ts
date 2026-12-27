export type ManualBook = {
  id: string;
  user_id: string;
  title: string;
  author: string | null;
  genre: string | null;
  finished_on: string;
  rating: number | null;
  one_line_review: string | null;
  isbn: string | null;
  publisher: string | null;
  thumbnail_url: string | null;
  book_url: string | null;
};

export type YearBook = {
  id: string;
  source: "club" | "manual";
  title: string;
  author: string | null;
  genre: string | null;
  finishedOn: string;
  rating: number | null;
  oneLineReview: string | null;
  thumbnailUrl: string | null;
  bookUrl: string | null;
  manualId: string | null;
  reviewIds: string[];
};

export type Recommendation = {
  title: string;
  author: string;
  genre: string;
  reason: string;
  thumbnailUrl?: string | null;
  bookUrl?: string | null;
};
