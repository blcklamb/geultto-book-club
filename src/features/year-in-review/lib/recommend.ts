import type OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import type { Recommendation, YearBook } from "../types";
import { normalizeBookTitle } from "./collectYearBooks";
import { kakaoBookSearch } from "./kakaoBookSearch";

const candidate = z.object({ title: z.string(), author: z.string(), reason: z.string() });
const candidates = z.array(candidate).length(2);
const schema = z.object({
  recommendations: z.object({
    humanities: candidates,
    society: candidates,
    arts: candidates,
    science: candidates,
    literature: candidates,
  }),
});

const categories = [
  ["humanities", "인문"],
  ["society", "사회"],
  ["arts", "예술"],
  ["science", "과학"],
  ["literature", "문학"],
] as const;

export function hasFiveGenres(value: unknown): value is Recommendation[] {
  if (!Array.isArray(value) || value.length !== categories.length) return false;
  return categories.every(([, genre]) => value.filter((item) => item && typeof item === "object" && item.genre === genre).length === 1);
}

export async function recommendBooks(
  client: Pick<OpenAI, "responses">,
  model: string,
  input: unknown,
  readBooks: YearBook[],
  search: typeof kakaoBookSearch = kakaoBookSearch,
  previouslyRecommended: string[] = [],
): Promise<Recommendation[]> {
  const response = await client.responses.parse({
    model,
    instructions: "한국어로 답하세요. 인문, 사회, 예술, 과학, 문학 분야별로 실제 출판된 책 후보를 각각 2권씩 제시하세요. 분야는 책의 주된 내용으로 판단하고, 이미 읽은 책과 이전에 추천된 책과 후보 간 중복 도서는 제외하세요. 각 후보의 이유는 독자의 취향과 연결해 구체적으로 한두 문장으로 쓰세요. 사용자에게는 분야별로 검증된 한 권씩만 표시됩니다.",
    input: JSON.stringify(input),
    text: { format: zodTextFormat(schema, "year_book_recommendations") },
  });
  if (!response.output_parsed) throw new Error("추천 결과를 해석하지 못했습니다.");
  const read = new Set(readBooks.map((book) => normalizeBookTitle(book.title)));
  for (const title of previouslyRecommended) read.add(normalizeBookTitle(title));
  const seen = new Set<string>();
  const verified: Recommendation[] = [];
  for (const [key, genre] of categories) {
    let selected: Recommendation | null = null;
    for (const item of response.output_parsed.recommendations[key]) {
      const normalized = normalizeBookTitle(item.title);
      if (read.has(normalized) || seen.has(normalized)) continue;
      try {
        const result = await search(`${item.title} ${item.author}`);
        const match = result.books.find((book) => normalizeBookTitle(book.title) === normalized &&
          (!item.author || book.authors.some((author) => author.includes(item.author) || item.author.includes(author))));
        if (match) {
          selected = { ...item, genre, author: match.authors.join(", "), thumbnailUrl: match.thumbnailUrl, bookUrl: match.bookUrl };
          seen.add(normalized);
          break;
        }
      } catch {
        // Try the next candidate if Kakao search fails.
      }
    }
    if (!selected) throw new Error(`${genre} 분야의 도서를 확인하지 못했습니다.`);
    verified.push(selected);
  }
  return verified;
}
