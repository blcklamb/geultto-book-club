import { describe, expect, it } from "vitest";
import { alignRow, bookSize, coverSources, fitDistance, resultSlots, rowPositions, shelfPositions, spineLetters } from "../layout";

describe("shelfPositions", () => {
  it("centers the active book and keeps the others from overlapping it or each other", () => {
    const thickness = [0.2, 0.3, 0.25, 0.2];
    const x = shelfPositions(thickness, 1, 1.4);
    expect(x[1]).toBe(0);
    expect(x[0] + thickness[0] / 2).toBeLessThan(-0.7);
    expect(x[2] - thickness[2] / 2).toBeGreaterThan(0.7);
    expect(x[3] - x[2]).toBeGreaterThanOrEqual((thickness[2] + thickness[3]) / 2);
  });
  it("handles one book and an empty shelf", () => {
    expect(shelfPositions([0.3], 0, 1.4)).toEqual([0]);
    expect(shelfPositions([], 0, 1.4)).toEqual([]);
  });
});

describe("rowPositions", () => {
  it("spreads slots symmetrically around the center", () => {
    expect(rowPositions(3, 2)).toEqual([-2, 0, 2]);
    expect(rowPositions(2, 2)).toEqual([-1, 1]);
    expect(rowPositions(1, 2)).toEqual([0]);
  });
});

describe("resultSlots", () => {
  it("places revealed books by rank and leaves unrevealed ranks empty", () => {
    expect(resultSlots([{ rank: 5, ids: ["e", "f"] }, { rank: 4, ids: ["d"] }], 6)).toEqual([null, null, null, "d", "e", "f"]);
  });
  it("returns only empty slots before the first reveal and ignores ids past the last seat", () => {
    expect(resultSlots([], 3)).toEqual([null, null, null]);
    expect(resultSlots([{ rank: 3, ids: ["c", "d"] }], 3)).toEqual([null, null, "c"]);
  });
});

describe("fitDistance", () => {
  it("moves the camera back when a narrow viewport would crop the width", () => {
    const wide = fitDistance(10, 2, 4, 30);
    const narrow = fitDistance(10, 2, 1, 30);
    const visibleWidth = 2 * narrow * Math.tan((15 * Math.PI) / 180);
    expect(narrow).toBeGreaterThan(wide);
    expect(visibleWidth).toBeCloseTo(10);
  });
  it("uses the height when the viewport is wide", () => {
    expect(2 * fitDistance(1, 3, 5, 30) * Math.tan((15 * Math.PI) / 180)).toBeCloseTo(3);
  });
});

describe("bookSize", () => {
  it("is stable for a title and stays within the shelf limits", () => {
    expect(bookSize("소년이 온다")).toEqual(bookSize("소년이 온다"));
    for (const title of ["", "가", "아주 긴 제목의 책 이야기", "Sapiens"]) {
      const { height, thickness } = bookSize(title);
      expect(height).toBeGreaterThanOrEqual(1.9);
      expect(height).toBeLessThanOrEqual(2.1);
      expect(thickness).toBeGreaterThanOrEqual(0.24);
      expect(thickness).toBeLessThanOrEqual(0.34);
    }
  });
});

describe("spineLetters", () => {
  it("keeps short titles and shortens long ones to the limit", () => {
    expect(spineLetters("소년이 온다", 12)).toEqual(["소", "년", "이", " ", "온", "다"]);
    expect(spineLetters("가나다라마", 4)).toEqual(["가", "나", "다", "⋮"]);
  });
  it("drops the subtitle and does not split emoji", () => {
    expect(spineLetters("사피엔스: 유인원에서 사이보그까지", 12).join("")).toBe("사피엔스");
    expect(spineLetters("📚책", 4)).toEqual(["📚", "책"]);
  });
});

describe("coverSources", () => {
  it("prefers the full-size original of a Kakao thumbnail and keeps the thumbnail as a backup", () => {
    const thumb = "https://search1.kakaocdn.net/thumb/R120x174.q85/?fname=http%3A%2F%2Ft1.daumcdn.net%2Flbook%2Fimage%2F1";
    expect(coverSources(thumb)).toEqual(["https://t1.daumcdn.net/lbook/image/1", thumb]);
  });
  it("upgrades http covers and returns nothing for missing or invalid urls", () => {
    expect(coverSources("http://example.com/a.jpg")).toEqual(["https://example.com/a.jpg"]);
    expect(coverSources(null)).toEqual([]);
    expect(coverSources("not a url")).toEqual([]);
  });
});

describe("alignRow", () => {
  it("centers a row that fits in view", () => {
    expect(alignRow(-4, 1, 10)).toBeCloseTo(1.5);
  });
  it("keeps the active book centered in a long row but leaves no gap at either end", () => {
    expect(alignRow(-20, 20, 10)).toBeCloseTo(0);
    expect(alignRow(-20, 1, 10)).toBeCloseTo(4);
    expect(alignRow(-1, 20, 10)).toBeCloseTo(-4);
  });
});
