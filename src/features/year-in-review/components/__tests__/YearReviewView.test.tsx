import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { YearReviewView } from "../YearReviewView";
import { yearStats } from "../../lib/yearStats";
import type { YearBook } from "../../types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const data = { user: { id: "00000000-0000-0000-0000-000000000001", nickname: "독자" }, year: 2026, books: [], stats: yearStats([]), recommendations: null };
const book: YearBook = {
  id: "book-1", source: "manual", title: "테스트 책", author: null, genre: null,
  finishedOn: "2026-01-01", rating: null, oneLineReview: null,
  thumbnailUrl: null, bookUrl: null, manualId: "book-1", reviewIds: [],
};

describe("YearReviewView", () => {
  it("shows an empty shelf and disables generation without books", () => {
    render(<YearReviewView data={data} own limit={3} />);
    expect(screen.getByText("아직 읽은 책이 없습니다. 모임 참석 기록과 독후감이 자동으로 모입니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "추천 받기" })).toBeDisabled();
    expect(screen.getByText("남은 생성 횟수 3회")).toBeInTheDocument();
  });

  it("keeps another member's view read only", () => {
    render(<YearReviewView data={data} own={false} />);
    expect(screen.queryByRole("button", { name: "읽은 책 추가" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "추천 받기" })).not.toBeInTheDocument();
    expect(screen.getByText("회원이 받은 추천 도서입니다.")).toBeInTheDocument();
  });

  it("changes recommendation loading messages about every two seconds without repeating", () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<YearReviewView data={{ ...data, books: [book], stats: yearStats([book]) }} own />);
    fireEvent.click(screen.getByRole("button", { name: "추천 받기" }));
    expect(screen.getByRole("status")).toHaveTextContent("책 목록 살피는 중... 📚");
    act(() => { vi.advanceTimersByTime(1999); });
    expect(screen.getByRole("status")).toHaveTextContent("책 목록 살피는 중... 📚");
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByRole("status")).toHaveTextContent("독후감 읽는 중... 🔍");
    expect(screen.getByRole("button", { name: "추천 중…" })).toBeDisabled();
  });

  it("requests a fresh recommendation and replaces the old cards", async () => {
    const next = [{ title: "새 추천", author: "작가", genre: "인문", reason: "새 이유" }];
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ recommendations: next, remaining: 1 }) });
    vi.stubGlobal("fetch", fetcher);
    render(<YearReviewView data={{ ...data, books: [book], stats: yearStats([book]), recommendations: {
      recommendations: [{ title: "이전 추천", author: "작가", genre: "인문", reason: "이전 이유" }], generation_count: 1,
    } }} own limit={3} />);
    fireEvent.click(screen.getByRole("button", { name: "다시 추천 받기" }));
    await waitFor(() => expect(screen.getByText("새 추천")).toBeInTheDocument());
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ year: 2026, regenerate: true });
    expect(screen.queryByText("이전 추천")).not.toBeInTheDocument();
    expect(screen.getByText("남은 생성 횟수 1회")).toBeInTheDocument();
  });

  describe("adding a recommendation to the sixth cohort candidates", () => {
    afterEach(() => { toast.dismiss(); });
    const picks = [
      { title: "철학의 위안", author: "보에티우스", genre: "인문", reason: "이유 하나", thumbnailUrl: "https://example.com/a.jpg", bookUrl: "https://example.com/a" },
      { title: "선량한 차별주의자", author: "김지혜", genre: "사회", reason: "이유 둘" },
    ];
    const show = () => render(<><Toaster /><YearReviewView data={{ ...data, recommendations: { recommendations: picks, generation_count: 1 } }} own /></>);
    const toastWith = async (text: string) => {
      const element = (await screen.findByText(text)).closest("[data-sonner-toast]");
      expect(element).not.toBeNull();
      return element as HTMLElement;
    };

    it("shows progress and then a success toast naming the added book", async () => {
      let finish: (value: unknown) => void = () => {};
      const fetcher = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
      vi.stubGlobal("fetch", fetcher);
      show();
      fireEvent.click(screen.getAllByRole("button", { name: "6기 발제 후보에 담기" })[0]);
      expect(await toastWith("후보에 담는 중…")).toHaveAttribute("data-type", "loading");
      await act(async () => { finish({ ok: true, json: async () => ({ ok: true }) }); });
      expect(await toastWith("『철학의 위안』을(를) 6기 발제 후보에 담았습니다.")).toHaveAttribute("data-type", "success");
      expect(screen.queryByText("후보에 담는 중…")).not.toBeInTheDocument();
      const [url, options] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe("/api/cohort-vote");
      expect(JSON.parse(String(options.body))).toEqual({ action: "cart", title: "철학의 위안", author: "보에티우스", thumbnailUrl: "https://example.com/a.jpg", bookUrl: "https://example.com/a" });
    });

    it("shows the server's reason in an error toast when the book is refused", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ message: "6기 참여자만 이용할 수 있습니다." }) }));
      show();
      fireEvent.click(screen.getAllByRole("button", { name: "6기 발제 후보에 담기" })[1]);
      expect(await toastWith("6기 참여자만 이용할 수 있습니다.")).toHaveAttribute("data-type", "error");
      expect(screen.queryByText(/담았습니다/)).not.toBeInTheDocument();
    });

    it("shows an error toast when the request cannot be completed", async () => {
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
      show();
      fireEvent.click(screen.getAllByRole("button", { name: "6기 발제 후보에 담기" })[0]);
      expect(await toastWith("후보에 담지 못했습니다. 잠시 후 다시 시도해 주세요.")).toHaveAttribute("data-type", "error");
    });
  });
});
