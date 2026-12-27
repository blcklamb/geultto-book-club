import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CohortBallotPanel, CohortResultsPanel } from "./CohortVotePanels";

afterEach(cleanup);

const books = Array.from({ length: 7 }, (_, index) => ({ id: `b${index + 1}`, title: `후보 ${index + 1}`, author: "저자", thumbnail_url: null, representative_genre: "문학" }));
const results = { status: "final" as const, books, cutoffCandidates: [], revealable: true, scheduleRegistered: false, selectedCount: 6, admin: false, busy: false, onStartRunoff: vi.fn(), onReveal: vi.fn(), onSchedule: vi.fn() };

describe("CohortResultsPanel", () => {
  it("lists revealed groups from the highest rank with their votes", () => {
    render(<CohortResultsPanel {...results} revealedGroups={[{ rank: 5, votes: 2, ids: ["b5", "b6"] }, { rank: 4, votes: 3, ids: ["b4"] }]} />);
    expect(screen.getAllByRole("heading", { level: 3 }).map((item) => item.textContent)).toEqual(["4위", "5위"]);
    expect(screen.getByText("후보 4")).toBeInTheDocument();
    expect(screen.getByText("후보 6")).toBeInTheDocument();
    expect(screen.queryByText("후보 1")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "다음 순위 공개" })).not.toBeInTheDocument();
  });

  it("explains the wait before anything is revealed", () => {
    render(<CohortResultsPanel {...results} admin revealedGroups={[]} />);
    expect(screen.getByText("아직 공개된 순위가 없습니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다음 순위 공개" })).toBeEnabled();
  });
});

describe("CohortBallotPanel", () => {
  it("reports how many books are left to pick in a runoff", () => {
    render(<CohortBallotPanel books={books} nominations={[]} round={{ round: 1, seats: 2, candidate_ids: ["b1", "b2", "b3"] }} draft={["b2"]} ballot={[]} turnout={0} membersCount={4} busy={false} canVote onToggle={vi.fn()} onSubmit={vi.fn()} />);
    expect(screen.getByRole("progressbar", { name: "책 선택 진행" })).toHaveAttribute("aria-valuenow", "1");
    expect(screen.getByText("1권 더 선택해 주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "선택한 책 투표하기" })).toBeDisabled();
    expect(screen.queryByRole("checkbox", { name: "후보 7 선택" })).not.toBeInTheDocument();
  });
});
