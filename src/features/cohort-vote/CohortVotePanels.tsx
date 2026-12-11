import Image from "next/image";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";

type Book = {
  id: string;
  title: string;
  author: string;
  thumbnail_url: string | null;
  representative_genre: string;
};

type Nomination = { candidate_id: string; reason: string };
type Round = { round: number; seats: number; candidate_ids: string[] };

function BookCover({ book }: { book: Book }) {
  return book.thumbnail_url
    ? <Image src={book.thumbnail_url} alt="" width={64} height={92} unoptimized className="h-[92px] w-16 shrink-0 rounded-md object-cover ring-1 ring-black/10" />
    : <div aria-hidden="true" className="flex h-[92px] w-16 shrink-0 items-center justify-center rounded-md bg-muted text-2xl">📖</div>;
}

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
  if (!round) return <section className="mx-auto max-w-3xl rounded-xl border bg-card p-8 text-center"><h2 className="text-xl font-semibold">투표를 준비하고 있습니다</h2><p className="mt-2 text-sm text-muted-foreground">후보 목록이 열리면 이곳에서 선택할 수 있습니다.</p></section>;
  const isRunoff = round.round > 0;
  const candidates = books.filter((book) => round.candidate_ids.includes(book.id));
  const completed = draft.length === round.seats;
  return <section aria-labelledby="ballot-title" className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col">
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-primary">{isRunoff ? `결선 ${round.round}차` : "본투표"}</p>
        <h2 id="ballot-title" className="mt-2 text-balance text-2xl font-semibold tracking-tight md:text-3xl">{isRunoff ? `남은 자리 ${round.seats}권을 골라주세요` : "함께 읽을 책 6권을 골라주세요"}</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{isRunoff ? "동점 후보 가운데 남은 자리 수만큼 선택합니다." : "각 책의 표지와 발제 이유를 살펴보고 서로 다른 책 6권을 선택합니다."} 투표가 끝나기 전까지 선택을 바꿀 수 있습니다.</p>
      </div>
      <div className="rounded-lg border border-border bg-card px-4 py-3 text-right text-sm" aria-live="polite">
        <p className="text-xs text-muted-foreground">참여 현황</p>
        <p className="mt-1 font-semibold tabular-nums">{turnout}/{membersCount}명 완료</p>
      </div>
    </div>
    {ballot.length > 0 && <p role="status" className="mb-5 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-foreground">투표를 제출했습니다. 종료 전까지 아래에서 선택을 바꾼 뒤 다시 제출할 수 있습니다.</p>}
    {!canVote && <p className="mb-5 rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">6기 참여자만 투표할 수 있습니다. 참여 현황은 이곳에서 확인할 수 있습니다.</p>}
    {candidates.length === 0 ? <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">투표 후보가 없습니다.</p> : <div className="grid gap-3 pb-6 md:grid-cols-2">
      {candidates.map((book) => {
        const checked = draft.includes(book.id);
        const unavailable = !checked && draft.length >= round.seats;
        const reason = nominations.filter((item) => item.candidate_id === book.id).map((item) => item.reason).filter(Boolean).join(" · ");
        return <label key={book.id} className={`group flex min-w-0 gap-4 rounded-xl border p-4 transition-colors focus-within:ring-2 focus-within:ring-ring ${checked ? "border-primary bg-primary/5" : "border-border bg-card hover:border-primary/50 hover:bg-muted/40"} ${!canVote || unavailable ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}>
          <input type="checkbox" name="selectedBooks" value={book.id} checked={checked} disabled={!canVote || unavailable} onChange={() => onToggle(book.id)} className="sr-only" aria-label={`${book.title} 선택`} />
          <BookCover book={book} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs font-medium text-primary">{book.representative_genre}</span>
            <span className="mt-1 line-clamp-2 text-base font-semibold leading-6">{book.title}</span>
            <span className="mt-1 truncate text-sm text-muted-foreground">{book.author}</span>
            <span className="mt-3 line-clamp-2 break-words text-sm leading-5 text-muted-foreground">{reason || "발제 이유가 아직 없습니다."}</span>
          </span>
          <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-full border ${checked ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background group-hover:border-primary/50"}`}>{checked && <Check className="size-4" />}</span>
        </label>;
      })}
    </div>}
    {canVote && <div className="sticky bottom-0 z-10 mt-auto flex flex-wrap items-center justify-between gap-4 border-t border-border bg-background/95 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/85">
      <div className="min-w-[180px] flex-1"><p aria-live="polite" className="text-sm font-medium"><span className="tabular-nums">{draft.length}/{round.seats}</span>권 선택</p><div role="progressbar" aria-label="책 선택 진행" aria-valuenow={draft.length} aria-valuemin={0} aria-valuemax={round.seats} className="mt-2 h-1.5 max-w-xs overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none" style={{ width: `${Math.min(100, draft.length / round.seats * 100)}%` }} /></div><p className="mt-1 text-xs text-muted-foreground">{completed ? "선택을 마쳤습니다." : `${round.seats - draft.length}권 더 선택해 주세요.`}</p></div>
      <Button type="button" size="lg" disabled={busy || !completed} onClick={onSubmit} className="min-w-40">{busy ? "저장 중…" : ballot.length ? "수정한 투표 저장" : "선택한 책 투표하기"}</Button>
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
  return <section aria-labelledby="results-title" className="mx-auto w-full max-w-4xl space-y-6 pb-8">
    <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-primary">투표 결과</p><h2 id="results-title" className="mt-2 text-balance text-2xl font-semibold tracking-tight md:text-3xl">{status === "closed" ? "마지막 자리에 동점이 생겼습니다" : "선정 도서를 공개합니다"}</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{status === "closed" ? "남은 자리를 정하기 위해 동점 후보끼리 결선 투표를 진행합니다." : "운영자가 낮은 순위부터 차례로 결과를 공개합니다."}</p></div>
    {status === "closed" ? <div className="rounded-xl border border-border bg-card p-5"><h3 className="font-semibold">결선 후보 {tiedBooks.length}권</h3><div className="mt-4 grid gap-3 sm:grid-cols-2">{tiedBooks.map((book) => <div key={book.id} className="flex min-w-0 items-center gap-3 rounded-lg bg-muted/50 p-3"><BookCover book={book} /><div className="min-w-0"><p className="line-clamp-2 font-medium">{book.title}</p><p className="mt-1 truncate text-sm text-muted-foreground">{book.author}</p></div></div>)}</div>{admin && <Button type="button" className="mt-5" disabled={busy} onClick={onStartRunoff}>결선 투표 시작</Button>}</div> : <>
      {revealedGroups.length === 0 && <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center"><p className="font-medium">아직 공개된 순위가 없습니다.</p><p className="mt-1 text-sm text-muted-foreground">운영자가 공개하면 이곳에 선정 도서가 나타납니다.</p></div>}
      {revealedGroups.map((group) => <div key={group.rank} className="rounded-xl border border-border bg-card p-5"><div className="mb-4 flex items-baseline justify-between"><h3 className="text-xl font-semibold tabular-nums">{group.rank}위</h3><span className="text-sm tabular-nums text-muted-foreground">{group.votes}표</span></div><div className="space-y-3">{group.ids.map((id) => { const book = books.find((item) => item.id === id); return book && <div key={id} className="flex min-w-0 items-center gap-4 rounded-lg bg-muted/40 p-3"><BookCover book={book} /><div className="min-w-0"><p className="line-clamp-2 font-medium">{book.title}</p><p className="mt-1 truncate text-sm text-muted-foreground">{book.author} · {book.representative_genre}</p></div></div>; })}</div></div>)}
      {admin && <div className="flex flex-wrap gap-3">{revealable && <Button type="button" disabled={busy} onClick={onReveal}>다음 순위 공개</Button>}{selectedCount === 6 && !scheduleRegistered && <Button type="button" variant={revealable ? "outline" : "default"} onClick={onSchedule}>6권 일정 등록하기</Button>}</div>}
      {scheduleRegistered && <p className="rounded-lg bg-muted px-4 py-3 text-sm">6권의 일정이 등록되었습니다.</p>}
    </>}
  </section>;
}
