import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ManualBookDialog } from "../ManualBookDialog";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("ManualBookDialog", () => {
  it("searches, selects a book, and submits its metadata", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ books: [{ title: "검색된 책", authors: ["작가"], publisher: "출판사", isbn: "1234567890123", thumbnailUrl: "https://example.com/cover.jpg", bookUrl: "https://example.com/book", publishedOn: null }], hasMore: false }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ book: {} }) });
    vi.stubGlobal("fetch", fetcher);
    const saved = vi.fn(); const user = userEvent.setup();
    render(<ManualBookDialog onSaved={saved} />);
    await user.click(screen.getByRole("button", { name: "읽은 책 추가" }));
    await user.type(screen.getByRole("textbox", { name: "책 검색" }), "검색된 책");
    await user.click(await screen.findByRole("button", { name: /검색된 책/ }));
    expect(screen.getByRole("textbox", { name: "제목 *" })).toHaveValue("검색된 책");
    expect(screen.getByRole("textbox", { name: "저자" })).toHaveValue("작가");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toMatchObject({ title: "검색된 책", isbn: "1234567890123", publisher: "출판사" });
  });

  it("allows direct entry after a search failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const user = userEvent.setup();
    render(<ManualBookDialog onSaved={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "읽은 책 추가" }));
    await user.type(screen.getByRole("textbox", { name: "책 검색" }), "실패");
    expect(await screen.findByRole("alert")).toHaveTextContent("직접 입력");
    await user.click(screen.getByRole("button", { name: "직접 입력" }));
    expect(screen.getByRole("textbox", { name: "제목 *" })).toBeInTheDocument();
  });
});
