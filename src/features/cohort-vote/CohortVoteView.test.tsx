import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CohortVoteView } from "./CohortVoteView";

vi.mock("@supabase/client", () => ({
  createClient: () => ({
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    removeChannel: vi.fn(),
  }),
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState(null, "", "/cohort-vote"); });

describe("CohortVoteView notes", () => {
  it("uses each nominator's stored color and keeps shared books white", async () => {
    const first = "11111111-1111-4111-8111-111111111111";
    const second = "22222222-2222-4222-8222-222222222222";
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({
      election: { id: "33333333-3333-4333-8333-333333333333", status: "setup", nomination_deadline: "2099-01-01T01:00:00Z", vote_starts_at: null, current_round: 0, selected_ids: [] },
      userId: first, admin: false, member: true,
      candidates: [
        { id: "book-a", title: "첫 책", author: "저자", thumbnail_url: null, book_url: null, representative_genre: "인문", x: 0, y: 0 },
        { id: "book-b", title: "함께 낸 책", author: "저자", thumbnail_url: null, book_url: null, representative_genre: "사회", x: 380, y: 0 },
      ],
      nominations: [
        { candidate_id: "book-a", user_id: first, genre: "인문", reason: "이유" },
        { candidate_id: "book-b", user_id: first, genre: "사회", reason: "이유" },
        { candidate_id: "book-b", user_id: second, genre: "사회", reason: "이유" },
      ],
      nominatorColors: { [first]: "#c8d9e8", [second]: "#e8d9c8" },
      notes: [], cart: [], activeRound: null,
    }) })));
    render(<CohortVoteView />);
    expect((await screen.findByRole("heading", { name: "첫 책" })).closest("article")).toHaveStyle({ backgroundColor: "#c8d9e8" });
    expect(screen.getByRole("heading", { name: "함께 낸 책" }).closest("article")).toHaveStyle({ backgroundColor: "#ffffff" });
  });

  it("creates book notes and free stickers from canvas popovers", async () => {
    const candidateId = "11111111-1111-4111-8111-111111111111";
    const data = {
      election: { id: "22222222-2222-4222-8222-222222222222", status: "setup", nomination_deadline: "2099-01-01T01:00:00Z", vote_starts_at: "2099-01-01T02:00:00Z", current_round: 0, selected_ids: [] },
      userId: "33333333-3333-4333-8333-333333333333", member: true, admin: false,
      candidates: [{ id: candidateId, title: "테스트 책", author: "저자", thumbnail_url: null, book_url: null, representative_genre: "인문", x: 0, y: 0 }],
      nominations: [{ candidate_id: candidateId, user_id: "33333333-3333-4333-8333-333333333333", genre: "인문", reason: "함께 읽고 싶어요" }],
      notes: [], cart: [], activeRound: null,
    };
    const posted: Array<Record<string, unknown>> = [];
    vi.stubGlobal("fetch", vi.fn(async (_input: string, options?: RequestInit) => {
      if (options?.method === "POST") {
        posted.push(JSON.parse(String(options.body)) as Record<string, unknown>);
        return { ok: true, json: async () => ({ ok: true }) };
      }
      return { ok: true, json: async () => data };
    }));
    const user = userEvent.setup();
    render(<CohortVoteView />);

    await user.click(await screen.findByRole("button", { name: "발제 등록하기" }));
    expect(screen.getByRole("dialog", { name: "발제 등록하기" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "도서 검색" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.click(screen.getByRole("button", { name: "수정" }));
    expect(screen.getByRole("dialog", { name: "발제 등록하기" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "발제 이유" })).toHaveValue("함께 읽고 싶어요");
    await user.click(screen.getByRole("button", { name: "Close" }));

    await user.click(await screen.findByRole("button", { name: "테스트 책에 메모 남기기" }));
    expect(screen.getByRole("dialog", { name: "책 메모 작성" })).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "메모 내용" }), "책에 남길 생각");
    await user.click(screen.getByRole("button", { name: "메모 추가" }));
    await waitFor(() => expect(posted[0]).toMatchObject({ action: "note", candidateId, body: "책에 남길 생각" }));

    await user.click(screen.getByRole("button", { name: "자유 스티커 추가" }));
    expect(screen.getByRole("dialog", { name: "자유 스티커 작성" })).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "메모 내용" }), "자유 메모");
    await user.click(screen.getByRole("button", { name: "메모 추가" }));
    await waitFor(() => expect(posted[1]).toMatchObject({ action: "note", candidateId: "", body: "자유 메모" }));
  });

  it("opens election creation from the settings button", async () => {
    const posted: Array<Record<string, unknown>> = [];
    vi.stubGlobal("fetch", vi.fn(async (_input: string, options?: RequestInit) => {
      if (options?.method === "POST") {
        posted.push(JSON.parse(String(options.body)) as Record<string, unknown>);
        return { ok: true, json: async () => ({ ok: true }) };
      }
      return { ok: true, json: async () => ({ election: null, admin: true, member: false, users: [] }) };
    }));
    const user = userEvent.setup();
    render(<CohortVoteView />);
    await user.click(await screen.findByRole("button", { name: "운영 설정" }));
    expect(screen.getByRole("dialog", { name: "운영 설정" })).toBeInTheDocument();
    expect(screen.queryByLabelText("발제 마감 시각 (한국 시간)")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "6기 투표 만들기" }));
    await waitFor(() => expect(posted).toContainEqual({ action: "create" }));
  });

  it("lets an administrator close nominations by opening voting", async () => {
    vi.stubGlobal("confirm", vi.fn(() => true));
    const data = {
      election: { id: "22222222-2222-4222-8222-222222222222", status: "setup", nomination_deadline: "2020-01-01T01:00:00Z", vote_starts_at: null, current_round: 0, selected_ids: [] },
      admin: true, member: false, membersCount: 1, memberIds: ["33333333-3333-4333-8333-333333333333"], users: [],
      candidates: Array.from({ length: 6 }, (_, index) => ({ id: `book-${index}`, title: `책 ${index + 1}`, author: "저자", thumbnail_url: null, book_url: null, representative_genre: "인문", x: 0, y: index * 240 })),
      nominations: [], notes: [], cart: [], activeRound: null,
    };
    const posted: Array<Record<string, unknown>> = [];
    vi.stubGlobal("fetch", vi.fn(async (_input: string, options?: RequestInit) => {
      if (options?.method === "POST") {
        posted.push(JSON.parse(String(options.body)) as Record<string, unknown>);
        return { ok: true, json: async () => ({ ok: true }) };
      }
      return { ok: true, json: async () => data };
    }));
    const user = userEvent.setup();
    render(<CohortVoteView />);
    await user.click(await screen.findByRole("button", { name: "운영 설정" }));
    expect(screen.queryByLabelText("발제 마감 시각 (한국 시간)")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "발제 마감 연장" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "투표 시작" }));
    await waitFor(() => expect(posted).toContainEqual({ action: "startVote" }));
  });

  it("opens a focused ballot and requires exactly six different books", async () => {
    const books = Array.from({ length: 7 }, (_, index) => ({ id: `book-${index}`, title: `후보 책 ${index + 1}`, author: "저자", thumbnail_url: null, book_url: null, representative_genre: "인문", x: 0, y: index * 240 }));
    const data = {
      election: { id: "22222222-2222-4222-8222-222222222222", status: "voting", nomination_deadline: "2020-01-01T01:00:00Z", vote_starts_at: "2020-01-01T01:00:00Z", current_round: 0, selected_ids: [] },
      userId: "33333333-3333-4333-8333-333333333333", admin: false, member: true, membersCount: 3, turnout: 1,
      candidates: books, nominations: [], notes: [], cart: [], ballot: [], activeRound: { round: 0, seats: 6, candidate_ids: books.map((book) => book.id) },
    };
    const posted: Array<Record<string, unknown>> = [];
    vi.stubGlobal("fetch", vi.fn(async (_input: string, options?: RequestInit) => {
      if (options?.method === "POST") {
        posted.push(JSON.parse(String(options.body)) as Record<string, unknown>);
        return { ok: true, json: async () => ({ ok: true }) };
      }
      return { ok: true, json: async () => data };
    }));
    const user = userEvent.setup();
    render(<CohortVoteView />);
    expect(await screen.findByRole("heading", { name: "함께 읽을 책 6권을 골라주세요" })).toBeInTheDocument();
    expect(screen.getByText("1/3명 완료")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "발제 등록하기" })).not.toBeInTheDocument();
    for (let index = 1; index <= 6; index++) await user.click(screen.getByRole("checkbox", { name: `후보 책 ${index} 선택` }));
    expect(screen.getByRole("checkbox", { name: "후보 책 7 선택" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "선택한 책 투표하기" }));
    await waitFor(() => expect(posted).toContainEqual({ action: "vote", candidateIds: books.slice(0, 6).map((book) => book.id) }));
  });

  describe("reset", () => {
    const electionId = "22222222-2222-4222-8222-222222222222";
    const makeData = (overrides: Record<string, unknown> = {}, admin = true) => ({
      election: { id: electionId, status: "voting", nomination_deadline: "2020-01-01T01:00:00Z", vote_starts_at: "2020-01-01T01:00:00Z", current_round: 0, selected_ids: [], schedule_registered_at: null, ...overrides },
      userId: "33333333-3333-4333-8333-333333333333", admin, member: true, membersCount: 1, turnout: 0, memberIds: [], users: [],
      candidates: [], nominations: [], notes: [], cart: [], ballot: [], activeRound: null,
    });

    it("requires typing the confirmation word, then sends the election being viewed and returns to the empty state", async () => {
      let removed = false;
      const posted: Array<Record<string, unknown>> = [];
      vi.stubGlobal("fetch", vi.fn(async (_input: string, options?: RequestInit) => {
        if (options?.method === "POST") {
          posted.push(JSON.parse(String(options.body)) as Record<string, unknown>);
          removed = true;
          return { ok: true, json: async () => ({ ok: true }) };
        }
        return { ok: true, json: async () => removed ? { election: null, admin: true, member: false, users: [] } : makeData() };
      }));
      const user = userEvent.setup();
      render(<CohortVoteView />);
      await user.click(await screen.findByRole("button", { name: "운영 설정" }));
      const button = screen.getByRole("button", { name: "6기 투표 초기화" });
      expect(button).toBeDisabled();
      await user.type(screen.getByRole("textbox", { name: /초기화.*입력/ }), "초기");
      expect(button).toBeDisabled();
      await user.type(screen.getByRole("textbox", { name: /초기화.*입력/ }), "화");
      await user.click(button);
      expect(posted).toEqual([{ action: "reset", electionId }]);
      expect(await screen.findByRole("heading", { name: "아직 6기 투표가 열리지 않았습니다." })).toBeInTheDocument();
      expect(screen.queryByRole("dialog", { name: "운영 설정" })).not.toBeInTheDocument();
    });

    it("explains why reset is unavailable once schedules are registered", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => makeData({ status: "final", schedule_registered_at: "2026-12-20T00:00:00Z" }) })));
      const user = userEvent.setup();
      render(<CohortVoteView />);
      await user.click(await screen.findByRole("button", { name: "운영 설정" }));
      expect(screen.getByText("모임 일정이 등록되어 초기화할 수 없습니다.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "6기 투표 초기화" })).not.toBeInTheDocument();
    });

    it("does not carry a selection over to the election created after a reset", async () => {
      const books = (prefix: string) => Array.from({ length: 6 }, (_, index) => ({ id: `${prefix}-${index}`, title: `${prefix} 책 ${index}`, author: "저자", thumbnail_url: null, book_url: null, representative_genre: "인문", x: 0, y: 0 }));
      const voting = (id: string, prefix: string) => ({ ...makeData({ id }, false), candidates: books(prefix), activeRound: { round: 0, seats: 6, candidate_ids: books(prefix).map((book) => book.id) } });
      let current = voting(electionId, "이전");
      vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => current })));
      const user = userEvent.setup();
      render(<CohortVoteView />);
      await user.click(await screen.findByRole("checkbox", { name: "이전 책 0 선택" }));
      expect(screen.getByText("1/6권 선택")).toBeInTheDocument();
      current = voting("44444444-4444-4444-8444-444444444444", "새");
      expect(await screen.findByRole("checkbox", { name: "새 책 0 선택" }, { timeout: 4000 })).not.toBeChecked();
      expect(screen.getByText("0/6권 선택")).toBeInTheDocument();
    });
  });

  describe("participant selection", () => {
    const people = [{ id: "user-a", nickname: "하늘" }, { id: "user-b", nickname: "도윤" }, { id: "user-c", nickname: "지우" }];
    const dataWith = (memberIds: string[]) => ({
      election: { id: "22222222-2222-4222-8222-222222222222", status: "setup", nomination_deadline: "2099-01-01T01:00:00Z", vote_starts_at: null, current_round: 0, selected_ids: [], schedule_registered_at: null },
      userId: "admin", admin: true, member: false, membersCount: memberIds.length, memberIds, users: people,
      candidates: [], nominations: [], notes: [], cart: [], ballot: [], activeRound: null,
    });
    const response = (body: unknown, ok = true) => ({ ok, json: async () => body });

    it("keeps every participant when several are toggled before the first save finishes", async () => {
      let saved: string[] = [];
      const waiting: Array<() => void> = [];
      vi.stubGlobal("fetch", vi.fn(async (_input: string, options?: RequestInit) => {
        if (options?.method !== "POST") return response(dataWith(saved));
        const { userIds } = JSON.parse(String(options.body)) as { userIds: string[] };
        await new Promise<void>((resolve) => waiting.push(resolve));
        saved = userIds;
        return response({ ok: true });
      }));
      const user = userEvent.setup();
      render(<CohortVoteView />);
      await user.click(await screen.findByRole("button", { name: "운영 설정" }));
      await user.click(screen.getByRole("checkbox", { name: "하늘" }));
      await user.click(screen.getByRole("checkbox", { name: "도윤" }));
      await user.click(screen.getByRole("checkbox", { name: "지우" }));
      await user.click(screen.getByRole("checkbox", { name: "도윤" }));
      expect(screen.getByRole("checkbox", { name: "하늘" })).toBeChecked();
      expect(screen.getByRole("checkbox", { name: "도윤" })).not.toBeChecked();
      expect(waiting).toHaveLength(1);
      waiting[0]();
      await waitFor(() => expect(waiting).toHaveLength(2));
      waiting[1]();
      await waitFor(() => expect(saved).toEqual(["user-a", "user-c"]));
      expect(await screen.findByText("2명 선택")).toBeInTheDocument();
    });

    it("returns to the saved list when a save fails", async () => {
      vi.stubGlobal("fetch", vi.fn(async (_input: string, options?: RequestInit) => options?.method === "POST"
        ? response({ message: "승인된 회원만 지정할 수 있습니다." }, false) : response(dataWith(["user-b"]))));
      const user = userEvent.setup();
      render(<CohortVoteView />);
      await user.click(await screen.findByRole("button", { name: "운영 설정" }));
      await user.click(screen.getByRole("checkbox", { name: "하늘" }));
      await waitFor(() => expect(screen.getByRole("checkbox", { name: "하늘" })).not.toBeChecked());
      expect(screen.getByRole("checkbox", { name: "도윤" })).toBeChecked();
    });

    it("ignores a slow poll that started before a newer refresh", async () => {
      let saved: string[] = [];
      let gets = 0;
      let finishSlowPoll = () => {};
      vi.stubGlobal("fetch", vi.fn(async (_input: string, options?: RequestInit) => {
        if (options?.method === "POST") {
          saved = (JSON.parse(String(options.body)) as { userIds: string[] }).userIds;
          return response({ ok: true });
        }
        gets += 1;
        const snapshot = dataWith(saved);
        if (gets === 2) await new Promise<void>((resolve) => { finishSlowPoll = resolve; });
        return response(snapshot);
      }));
      const user = userEvent.setup();
      render(<CohortVoteView />);
      await user.click(await screen.findByRole("button", { name: "운영 설정" }));
      await waitFor(() => expect(gets).toBe(2), { timeout: 3000 });
      await user.click(screen.getByRole("checkbox", { name: "하늘" }));
      await screen.findByText("1명 선택");
      await waitFor(() => expect(gets).toBeGreaterThanOrEqual(3));
      await act(async () => { finishSlowPoll(); });
      expect(screen.getByRole("checkbox", { name: "하늘" })).toBeChecked();
    });
  });
});
