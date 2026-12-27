import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BookStage, RevealScene, SlotScene } from "@/features/book-stage/BookStage";
import { BookThumb } from "@/features/book-stage/BookThumb";
import { resultSlots } from "@/features/book-stage/layout";
import { cn } from "@/lib/utils";

type Book = {
  id: string;
  title: string;
  author: string;
  thumbnail_url: string | null;
  representative_genre: string;
};

type Nomination = { candidate_id: string; reason: string };
type Round = { round: number; seats: number; candidate_ids: string[] };

const SEATS = 6;
const toStageBook = (book: Book) => ({ id: book.id, title: book.title, author: book.author, coverUrl: book.thumbnail_url });

export function CohortBallotPanel({ books, nominations, round, draft, ballot, turnout, membersCount, busy, canVote, onToggle, onSubmit }: {
  books: Book[];
  nominations: Nomination[];
  round: Round | null;
  draft: string[];
  ballot: string[];
  turnout: number;
  membersCount: number;
  busy: boolean;
  canVote: boolean;
  onToggle: (id: string) => void;
  onSubmit: () => void;
}) {
  if (!round) return <section className="py-16"><h2 className="text-xl font-semibold">투표를 준비하고 있습니다</h2><p className="mt-2 text-sm text-muted-foreground">후보 목록이 열리면 이곳에서 선택할 수 있습니다.</p></section>;
  const isRunoff = round.round > 0;
  const candidates = books.filter((book) => round.candidate_ids.includes(book.id));
  const completed = draft.length === round.seats;
  const picked = draft.flatMap((id) => candidates.find((book) => book.id === id) ?? []);
  return <section aria-labelledby="ballot-title" className="mx-auto w-full max-w-6xl">
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="max-w-2xl">
        {isRunoff ? <p className="text-sm font-semibold text-primary">결선 {round.round}차</p> : null}
        <h2 id="ballot-title" className="mt-1 text-balance text-2xl font-semibold tracking-tight md:text-3xl">{isRunoff ? `남은 자리 ${round.seats}권을 골라주세요` : "함께 읽을 책 6권을 골라주세요"}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{isRunoff ? "동점 후보 가운데 남은 자리 수만큼 선택합니다." : "각 책의 표지와 발제 이유를 살펴보고 서로 다른 책 6권을 선택합니다."} 투표가 끝나기 전까지 선택을 바꿀 수 있습니다.</p>
      </div>
      <p className="text-sm font-semibold tabular-nums" aria-live="polite">{turnout}/{membersCount}명 완료</p>
    </div>
    {ballot.length > 0 && <p role="status" className="mb-4 border-l-2 border-primary pl-4 text-sm">투표를 제출했습니다. 종료 전까지 아래에서 선택을 바꾼 뒤 다시 제출할 수 있습니다.</p>}
    {!canVote && <p className="mb-4 rounded-md bg-muted px-4 py-3 text-sm text-muted-foreground">6기 참여자만 투표할 수 있습니다. 참여 현황은 이곳에서 확인할 수 있습니다.</p>}
    {candidates.length === 0 ? <p className="border-y border-border py-8 text-sm text-muted-foreground">투표 후보가 없습니다.</p> : <div className="grid gap-x-8 border-t border-border md:grid-cols-2">
      {candidates.map((book) => {
        const checked = draft.includes(book.id);
        const unavailable = !checked && draft.length >= round.seats;
        const reason = nominations.filter((item) => item.candidate_id === book.id).map((item) => item.reason).filter(Boolean).join(" · ");
        return <label key={book.id} className={cn("group flex min-w-0 gap-4 rounded-md border-b border-border px-2 py-4 transition-colors focus-within:ring-2 focus-within:ring-inset focus-within:ring-ring", checked ? "bg-primary/5" : "hover:bg-muted", !canVote || unavailable ? "cursor-not-allowed" : "cursor-pointer", unavailable && "opacity-50")}>
          <input type="checkbox" name="selectedBooks" value={book.id} checked={checked} disabled={!canVote || unavailable} onChange={() => onToggle(book.id)} className="sr-only" aria-label={`${book.title} 선택`} />
          <BookThumb url={book.thumbnail_url} className="w-20" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs text-muted-foreground">{book.representative_genre}</span>
            <span className="mt-1 line-clamp-2 font-semibold leading-snug">{book.title}</span>
            <span className="mt-1 truncate text-sm text-muted-foreground">{book.author}</span>
            <span className="mt-2 line-clamp-2 break-words text-sm">{reason || "발제 이유가 아직 없습니다."}</span>
          </span>
          {canVote && <span aria-hidden="true" className={cn("flex size-6 shrink-0 items-center justify-center rounded-sm border transition-colors", checked ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background group-hover:border-primary")}>{checked && <Check className="size-4" />}</span>}
        </label>;
      })}
    </div>}
    {canVote && <div className="sticky bottom-0 z-10 mt-6 border-t border-border bg-background pb-4">
      <BookStage className="h-28 overflow-hidden bg-secondary sm:h-40"><SlotScene books={picked.map(toStageBook)} seats={round.seats} /></BookStage>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <div role="progressbar" aria-label="책 선택 진행" aria-valuenow={draft.length} aria-valuemin={0} aria-valuemax={round.seats}>
          <p aria-live="polite" className="text-sm"><span className="font-semibold tabular-nums">{draft.length}/{round.seats}권 선택</span><span className="ml-3 text-muted-foreground">{completed ? "선택을 마쳤습니다." : `${round.seats - draft.length}권 더 선택해 주세요.`}</span></p>
        </div>
        <Button type="button" size="lg" disabled={busy || !completed} onClick={onSubmit} className="w-full sm:w-auto sm:min-w-40">{busy ? "저장 중…" : ballot.length ? "수정한 투표 저장" : "선택한 책 투표하기"}</Button>
      </div>
    </div>}
  </section>;
}

export function CohortResultsPanel({ status, books, cutoffCandidates, revealedGroups, revealable, scheduleRegistered, selectedCount, admin, busy, onStartRunoff, onReveal, onSchedule }: {
  status: "closed" | "final";
  books: Book[];
  cutoffCandidates: string[];
  revealedGroups: { rank: number; votes: number; ids: string[] }[];
  revealable: boolean;
  scheduleRegistered: boolean;
  selectedCount: number;
  admin: boolean;
  busy: boolean;
  onStartRunoff: () => void;
  onReveal: () => void;
  onSchedule: () => void;
}) {
  const tiedBooks = books.filter((book) => cutoffCandidates.includes(book.id));
  const slots = resultSlots(revealedGroups, SEATS).map((id) => books.find((book) => book.id === id) ?? null);
  return <section aria-labelledby="results-title" className="mx-auto w-full max-w-6xl pb-8">
    <h2 id="results-title" className="text-balance text-2xl font-semibold tracking-tight md:text-3xl">{status === "closed" ? "마지막 자리에 동점이 생겼습니다" : "선정 도서를 공개합니다"}</h2>
    <p className="mt-2 text-sm text-muted-foreground">{status === "closed" ? "남은 자리를 정하기 위해 동점 후보끼리 결선 투표를 진행합니다." : "운영자가 낮은 순위부터 차례로 결과를 공개합니다."}</p>
    {status === "closed" ? <div className="mt-8">
      <h3 className="font-semibold">결선 후보 {tiedBooks.length}권</h3>
      <ul className="mt-4 grid gap-x-8 border-t border-border sm:grid-cols-2">{tiedBooks.map((book) => <li key={book.id} className="flex min-w-0 items-center gap-4 border-b border-border py-4"><BookThumb url={book.thumbnail_url} /><div className="min-w-0"><p className="line-clamp-2 font-semibold">{book.title}</p><p className="mt-1 truncate text-sm text-muted-foreground">{book.author}</p></div></li>)}</ul>
      {admin && <Button type="button" className="mt-6" disabled={busy} onClick={onStartRunoff}>결선 투표 시작</Button>}
    </div> : <>
      <BookStage className="mt-6 h-44 overflow-hidden rounded-lg bg-secondary sm:h-80"><RevealScene slots={slots.map((book) => book && toStageBook(book))} /></BookStage>
      {admin && (revealable || (selectedCount === SEATS && !scheduleRegistered)) && <div className="mt-4 flex flex-wrap gap-2">{revealable && <Button type="button" disabled={busy} onClick={onReveal}>다음 순위 공개</Button>}{selectedCount === SEATS && !scheduleRegistered && <Button type="button" variant={revealable ? "outline" : "default"} onClick={onSchedule}>6권 일정 등록하기</Button>}</div>}
      {scheduleRegistered && <p className="mt-4 text-sm text-muted-foreground">6권의 일정이 등록되었습니다.</p>}
      {revealedGroups.length === 0 ? <div className="mt-8 border-t border-border pt-6"><p className="font-semibold">아직 공개된 순위가 없습니다.</p><p className="mt-1 text-sm text-muted-foreground">운영자가 공개하면 이곳에 선정 도서가 나타납니다.</p></div> : <ol className="mt-8 border-t border-border">{[...revealedGroups].sort((a, b) => a.rank - b.rank).map((group) => <li key={group.rank} className="grid grid-cols-[4rem_1fr] gap-x-4 border-b border-border py-6 sm:grid-cols-[8rem_1fr]">
        <div><h3 className="text-xl font-semibold tabular-nums">{group.rank}위</h3><p className="mt-1 text-sm tabular-nums text-muted-foreground">{group.votes}표</p></div>
        <ul className="grid gap-4 md:grid-cols-2">{group.ids.map((id) => { const book = books.find((item) => item.id === id); return book && <li key={id} className="flex min-w-0 items-center gap-4"><BookThumb url={book.thumbnail_url} /><div className="min-w-0"><p className="line-clamp-2 font-semibold">{book.title}</p><p className="mt-1 text-sm text-muted-foreground">{book.author} · {book.representative_genre}</p></div></li>; })}</ul>
      </li>)}</ol>}
    </>}
  </section>;
}
