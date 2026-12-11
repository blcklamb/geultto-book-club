export type BookSearchResult = {
  title: string; authors: string[]; publisher: string | null; isbn: string | null;
  thumbnailUrl: string | null; bookUrl: string | null; publishedOn: string | null;
};

type KakaoDocument = { title: string; authors: string[]; publisher: string; isbn: string; thumbnail: string; url: string; datetime: string };

export class KakaoBookSearchError extends Error {
  constructor(public readonly kind: "configuration" | "upstream" | "timeout" | "unauthorized" | "rate_limit") {
    super(`Kakao book search: ${kind}`);
  }
}

export function parseKakaoBook(document: KakaoDocument): BookSearchResult {
  const isbns = document.isbn.split(/\s+/);
  const isbn = isbns.find((value) => /^\d{13}$/.test(value)) ?? isbns.find((value) => /^\d{9}[\dXx]$/.test(value)) ?? null;
  return {
    title: document.title, authors: document.authors, publisher: document.publisher || null,
    isbn, thumbnailUrl: document.thumbnail || null, bookUrl: document.url || null,
    publishedOn: document.datetime ? document.datetime.slice(0, 10) : null,
  };
}

export async function kakaoBookSearch(query: string, page = 1, fetcher: typeof fetch = fetch, key = process.env.KAKAO_REST_API_KEY) {
  if (!query.trim() || query.length > 100 || !Number.isInteger(page) || page < 1 || page > 50) throw new Error("검색어 또는 페이지가 올바르지 않습니다.");
  if (!key) throw new KakaoBookSearchError("configuration");
  const url = new URL("https://dapi.kakao.com/v3/search/book");
  url.searchParams.set("query", query.trim());
  url.searchParams.set("page", String(page));
  url.searchParams.set("size", "10");
  try {
    const response = await fetcher(url, { headers: { Authorization: `KakaoAK ${key}` }, signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new KakaoBookSearchError(response.status === 401 ? "unauthorized" : response.status === 429 ? "rate_limit" : "upstream");
    const body = await response.json() as { documents: KakaoDocument[]; meta: { is_end: boolean } };
    return { books: body.documents.map(parseKakaoBook), hasMore: !body.meta.is_end };
  } catch (error) {
    if (error instanceof KakaoBookSearchError) throw error;
    throw new KakaoBookSearchError(error instanceof Error && error.name === "TimeoutError" ? "timeout" : "upstream");
  }
}
