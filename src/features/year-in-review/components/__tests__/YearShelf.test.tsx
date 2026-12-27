import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { YearShelf } from "../YearShelf";
import type { YearBook } from "../../types";

afterEach(cleanup);

const book = (id: string, title: string, finishedOn: string): YearBook => ({
  id, title, finishedOn, source: "manual", author: "한강", genre: "문학", rating: 4, oneLineReview: null,
  thumbnailUrl: null, bookUrl: null, manualId: id, reviewIds: [],
});
const books = [book("a", "소년이 온다", "2026-01-10"), book("b", "흰", "2026-03-02"), book("c", "채식주의자", "2026-03-20")];
const monthly = [1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0];

describe("YearShelf", () => {
  it("starts on the most recent book and stops at both ends", async () => {
    const user = userEvent.setup();
    render(<YearShelf books={books} monthly={monthly} />);
    expect(screen.getByRole("heading", { name: "채식주의자" })).toBeInTheDocument();
    expect(screen.getByText("3 / 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다음 책" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "이전 책" }));
    await user.click(screen.getByRole("button", { name: "이전 책" }));
    expect(screen.getByRole("heading", { name: "소년이 온다" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "이전 책" })).toBeDisabled();
  });

  it("jumps to the first book of a month and disables months without books", async () => {
    const user = userEvent.setup();
    render(<YearShelf books={books} monthly={monthly} />);
    await user.click(screen.getByRole("button", { name: "3월 2권" }));
    expect(screen.getByRole("heading", { name: "흰" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "3월 2권" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "1월 1권" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "2월 0권" })).toBeDisabled();
  });

  it("keeps a valid selection when the selected book is deleted", () => {
    const { rerender } = render(<YearShelf books={books} monthly={monthly} />);
    rerender(<YearShelf books={books.slice(0, 1)} monthly={[1, ...Array(11).fill(0)]} />);
    expect(screen.getByRole("heading", { name: "소년이 온다" })).toBeInTheDocument();
    expect(screen.getByText("1 / 1")).toBeInTheDocument();
  });
});
