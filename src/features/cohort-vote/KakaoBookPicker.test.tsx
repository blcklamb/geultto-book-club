import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KakaoBookPicker } from "./KakaoBookPicker";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("KakaoBookPicker", () => {
  it("passes the selected book and its cover to candidate registration", async () => {
    const book = {
      title: "검색된 책", authors: ["저자"], publisher: "출판사", isbn: "1234567890123",
      thumbnailUrl: "https://example.com/cover.jpg", bookUrl: "https://example.com/book", publishedOn: null,
    };
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ books: [book], hasMore: false }) });
    vi.stubGlobal("fetch", fetcher);
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<KakaoBookPicker onSelect={onSelect} />);
    await user.type(screen.getByRole("textbox", { name: "도서 검색" }), "검색된 책");
    await user.click(await screen.findByRole("button", { name: /검색된 책/ }));
    expect(onSelect).toHaveBeenCalledWith(book);
    await waitFor(() => expect(fetcher).toHaveBeenCalledWith(expect.stringContaining("/api/year-in-review/book-search?query="), expect.anything()));
  });
});
