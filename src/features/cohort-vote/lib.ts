import { createHmac } from "node:crypto";

export const GENRES = ["인문", "사회", "예술", "과학", "문학"] as const;
export type Genre = (typeof GENRES)[number];

export function bookKey(title: string, author: string) {
  const clean = (value: string) => value.normalize("NFKC").toLocaleLowerCase("ko-KR").replace(/[\p{P}\p{S}\s]/gu, "");
  return `${clean(title)}:${clean(author)}`;
}

export function ballotId(electionId: string, round: number, userId: string) {
  const secret = process.env.COHORT_VOTE_HMAC_SECRET;
  if (!secret || secret.length < 32) throw new Error("COHORT_VOTE_HMAC_SECRET 설정이 필요합니다.");
  return createHmac("sha256", secret).update(`${electionId}:${round}:${userId}`).digest("hex");
}

export type VoteCount = { id: string; votes: number };
export function countVotes(candidateIds: string[], ballots: { candidate_ids: string[] }[]) {
  const counts = new Map(candidateIds.map((id) => [id, 0]));
  for (const ballot of ballots) for (const id of ballot.candidate_ids) {
    if (counts.has(id)) counts.set(id, counts.get(id)! + 1);
  }
  return [...counts].map(([id, votes]) => ({ id, votes })).sort((a, b) => b.votes - a.votes || a.id.localeCompare(b.id));
}

export function splitAtSeats(counts: VoteCount[], seats: number) {
  if (counts.length <= seats) return { winners: counts.map((item) => item.id), tied: [] as string[] };
  const threshold = counts[seats - 1].votes;
  const winners = counts.filter((item) => item.votes > threshold).map((item) => item.id);
  const tied = counts.filter((item) => item.votes === threshold).map((item) => item.id);
  return winners.length + tied.length <= seats
    ? { winners: [...winners, ...tied], tied: [] as string[] }
    : { winners, tied };
}

export function rankGroups(counts: VoteCount[]) {
  const groups: { rank: number; votes: number; ids: string[] }[] = [];
  for (let index = 0; index < counts.length;) {
    const votes = counts[index].votes;
    const ids = counts.slice(index).filter((item) => item.votes === votes).map((item) => item.id);
    groups.push({ rank: index + 1, votes, ids });
    index += ids.length;
  }
  return groups;
}
