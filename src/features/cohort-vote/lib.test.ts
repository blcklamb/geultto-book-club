import { afterEach, describe, expect, it } from "vitest";
import { ballotId, bookKey, countVotes, rankGroups, splitAtSeats } from "./lib";

describe("6기 투표 규칙", () => {
  afterEach(() => { delete process.env.COHORT_VOTE_HMAC_SECRET; });

  it("판본의 구두점과 공백이 달라도 제목·저자가 같으면 합친다", () => {
    expect(bookKey("책: 한 권", "홍 길동")).toBe(bookKey("책 한권", "홍길동"));
  });

  it("회원별 익명 식별자는 같은 회차에서 유지되고 다른 회차에서는 달라진다", () => {
    process.env.COHORT_VOTE_HMAC_SECRET = "0123456789abcdef0123456789abcdef";
    expect(ballotId("e", 0, "u")).toBe(ballotId("e", 0, "u"));
    expect(ballotId("e", 0, "u")).not.toBe(ballotId("e", 1, "u"));
  });

  it("6권 경계 동점만 결선으로 보내고 이미 확정된 책은 유지한다", () => {
    const books = ["a", "b", "c", "d", "e", "f", "g"];
    const ballots = [
      { candidate_ids: ["a", "b", "c", "d", "e", "f"] },
      { candidate_ids: ["a", "b", "c", "d", "e", "g"] },
    ];
    expect(splitAtSeats(countVotes(books, ballots), 6)).toEqual({ winners: ["a", "b", "c", "d", "e"], tied: ["f", "g"] });
  });

  it("공동 순위는 같은 묶음으로 공개한다", () => {
    expect(rankGroups([
      { id: "a", votes: 4 }, { id: "b", votes: 4 },
      { id: "c", votes: 3 }, { id: "d", votes: 3 }, { id: "e", votes: 3 },
      { id: "f", votes: 1 },
    ]).map((group) => group.rank).reverse()).toEqual([6, 3, 1]);
  });
});
