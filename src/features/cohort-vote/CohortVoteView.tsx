"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Image from "next/image";
import { toast } from "sonner";
import { ChevronLeft, GripVertical, MessageSquarePlus, Settings2, StickyNote, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { BookThumb } from "@/features/book-stage/BookThumb";
import { cn } from "@/lib/utils";
import { GENRES } from "./lib";
import { CohortResetSection } from "./CohortResetSection";
import { KakaoBookPicker } from "./KakaoBookPicker";
import { CohortBallotPanel, CohortResultsPanel } from "./CohortVotePanels";
import { createClient } from "@supabase/client";

type Candidate = { id: string; title: string; author: string; thumbnail_url: string | null; book_url: string | null; representative_genre: string; x: number; y: number };
type Note = { id: string; candidate_id: string | null; user_id: string; body: string; x: number; y: number };
type Election = { id: string; status: "setup" | "voting" | "closed" | "runoff" | "final"; nomination_deadline: string; vote_starts_at: string | null; current_round: number; reveal_step: number; selected_ids: string[]; schedule_registered_at: string | null };
type Data = { election: Election | null; userId?: string; admin: boolean; member: boolean; users?: { id: string; nickname: string }[]; memberIds?: string[]; membersCount?: number; participation?: { userId: string; voted: boolean }[]; candidates?: Candidate[]; nominations?: { candidate_id: string; user_id: string; genre: string; reason: string }[]; nominatorColors?: Record<string, string>; notes?: Note[]; cart?: { title: string; author: string; thumbnail_url: string | null; book_url: string | null }[]; ballot?: string[]; turnout?: number; activeRound?: { round: number; seats: number; candidate_ids: string[] } | null; cutoffCandidates?: string[]; results?: { id: string; votes: number }[]; revealedGroups?: { rank: number; votes: number; ids: string[] }[]; revealable?: boolean };
const kstIso = (value: string) => new Date(`${value}:00+09:00`).toISOString();

export function CohortVoteView() {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [book, setBook] = useState({ title: "", author: "", genre: "인문", reason: "", thumbnailUrl: "", bookUrl: "" });
  const [editingCandidateId, setEditingCandidateId] = useState<string | null>(null);
  const [nominationOpen, setNominationOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [view, setView] = useState<"board" | "vote" | "results">("board");
  const [note, setNote] = useState({ body: "", candidateId: "" });
  const [noteOpen, setNoteOpen] = useState(false);
  const [notePosition, setNotePosition] = useState({ left: 12, top: 12 });
  const [scheduleDates, setScheduleDates] = useState<Record<string, string>>({});
  const [place, setPlace] = useState("");
  const [localPositions, setLocalPositions] = useState<Record<string, { x: number; y: number }>>({});
  const roundRef = useRef<string | null>(null);
  const previousStatus = useRef<string | null>(null);
  const lastLoadError = useRef("");
  const refreshCount = useRef(0);
  const appliedRefresh = useRef(0);
  const [memberDraft, setMemberDraft] = useState<string[] | null>(null);
  const memberDraftRef = useRef<string[] | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const noteInputRef = useRef<HTMLTextAreaElement>(null);
  const noteTriggerRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{ kind: "candidate" | "note"; id: string; x: number; y: number; px: number; py: number } | null>(null);

  const refresh = useCallback(async () => {
    const order = ++refreshCount.current;
    try {
      const res = await fetch("/api/cohort-vote", { cache: "no-store" });
      const next = await res.json() as Data & { message?: string };
      if (!res.ok) throw new Error(next.message || "정보를 불러오지 못했습니다.");
      // 먼저 시작한 조회가 늦게 끝나면 이전 상태로 되돌아가므로 버린다.
      if (order < appliedRefresh.current) return;
      appliedRefresh.current = order;
      setData(next);
      lastLoadError.current = "";
      // 초기화 뒤 새로 만든 투표도 0회차에서 시작하므로 투표 id까지 함께 비교한다.
      const roundKey = next.election ? `${next.election.id}:${next.election.current_round}` : null;
      if (next.election && roundRef.current !== roundKey) {
        roundRef.current = roundKey;
        setDraft(next.ballot ?? []);
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "정보를 불러오지 못했습니다.";
      if (lastLoadError.current !== message) toast.error(message, { id: "cohort-vote-load" });
      lastLoadError.current = message;
    }
  }, []);
  useEffect(() => { void refresh(); const timer = setInterval(() => void refresh(), 2000); return () => clearInterval(timer); }, [refresh]);
  const status = data?.election?.status;
  useEffect(() => {
    if (!status || previousStatus.current === status) return;
    const fallback = status === "voting" || status === "runoff" ? "vote" : status === "setup" ? "board" : "results";
    const hash = window.location.hash.slice(1);
    const allowed = hash === "board" || (hash === "vote" && (status === "voting" || status === "runoff")) || (hash === "results" && (status === "closed" || status === "final"));
    const next = previousStatus.current === null && allowed ? hash as typeof fallback : fallback;
    previousStatus.current = status;
    setView(next);
    window.history.replaceState(null, "", `#${next}`);
  }, [status]);
  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.slice(1);
      if (hash === "board" || (hash === "vote" && (status === "voting" || status === "runoff")) || (hash === "results" && (status === "closed" || status === "final"))) setView(hash);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [status]);
  useEffect(() => {
    if (!data?.election?.id || (!data.member && !data.admin)) return;
    const supabase = createClient();
    const channel = supabase.channel(`cohort-board-${data.election.id}`);
    for (const table of ["cohort_book_candidates", "cohort_book_nominations", "cohort_canvas_notes"]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => void refresh());
    }
    channel.subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [data?.election?.id, data?.member, data?.admin, refresh]);

  async function send(action: string, payload: Record<string, unknown> = {}) {
    setBusy(true);
    try {
      const res = await fetch("/api/cohort-vote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...payload }) });
      const result = await res.json() as { message?: string };
      if (!res.ok) throw new Error(result.message || "요청에 실패했습니다.");
      await refresh();
      return true;
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "요청에 실패했습니다."); return false; }
    finally { setBusy(false); }
  }
  async function runAdminAction(action: string, confirmation?: string) {
    if (confirmation && !window.confirm(confirmation)) return;
    if (await send(action)) setSettingsOpen(false);
  }
  // 명단 전체를 교체하는 요청이라 한 번에 하나씩 보내고, 그 사이 바뀐 선택은 마지막 상태로 이어서 저장한다.
  async function toggleMember(userId: string) {
    const saving = memberDraftRef.current !== null;
    const current = memberDraftRef.current ?? data?.memberIds ?? [];
    const update = (next: string[] | null) => { memberDraftRef.current = next; setMemberDraft(next); };
    update(current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId]);
    if (saving) return;
    let sent: string[] | null = null;
    while (memberDraftRef.current !== sent) {
      sent = memberDraftRef.current;
      if (!await send("members", { userIds: sent })) break;
    }
    update(null);
  }
  async function resetElection(electionId: string) {
    if (!await send("reset", { electionId })) return;
    setSettingsOpen(false);
    setEditingCandidateId(null);
    toast.success("6기 투표를 초기화했습니다.");
  }
  async function saveNomination() {
    const saved = await send(editingCandidateId ? "updateNomination" : "nominate", { ...book, candidateId: editingCandidateId });
    if (saved) {
      setEditingCandidateId(null);
      setBook({ title: "", author: "", genre: "인문", reason: "", thumbnailUrl: "", bookUrl: "" });
      setNominationOpen(false);
    }
  }
  async function deleteNomination(candidateId: string, title: string) {
    if (!window.confirm(`「${title}」 발제를 삭제할까요?`)) return;
    if (await send("deleteNomination", { candidateId }) && editingCandidateId === candidateId) {
      setEditingCandidateId(null);
      setBook({ title: "", author: "", genre: "인문", reason: "", thumbnailUrl: "", bookUrl: "" });
    }
  }
  async function deleteNote(noteId: string) {
    if (!window.confirm("메모를 삭제할까요?")) return;
    await send("deleteNote", { noteId });
  }
  function openNoteComposer(candidateId: string, trigger: HTMLButtonElement) {
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const top = rect.bottom + 12 + 210 > window.innerHeight
      ? Math.max(12, rect.top - 222)
      : rect.bottom + 12;
    noteTriggerRef.current = trigger;
    setNote({ body: "", candidateId });
    setNotePosition({ left, top });
    setNoteOpen(true);
  }
  function closeNoteComposer() {
    setNoteOpen(false);
    noteTriggerRef.current?.focus();
  }
  async function saveNote() {
    const canvas = canvasRef.current;
    const saved = await send("note", {
      body: note.body, candidateId: note.candidateId,
      x: (canvas?.scrollLeft ?? 0) + 80,
      y: (canvas?.scrollTop ?? 0) + 100,
    });
    if (saved) {
      setNote({ body: "", candidateId: "" });
      closeNoteComposer();
    }
  }
  useEffect(() => {
    if (!noteOpen) return;
    noteInputRef.current?.focus();
    const onEscape = (event: KeyboardEvent) => { if (event.key === "Escape") closeNoteComposer(); };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [noteOpen]);
  function toggle(id: string) { setDraft((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]); }
  function goToView(next: "board" | "vote" | "results") {
    setView(next);
    window.history.replaceState(null, "", `#${next}`);
  }
  function startDrag(event: React.PointerEvent<HTMLButtonElement>, kind: "candidate" | "note", id: string, x: number, y: number) {
    event.preventDefault();
    dragRef.current = { kind, id, x, y, px: event.clientX, py: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveDrag(event: React.PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    setLocalPositions((current) => ({ ...current, [`${drag.kind}:${drag.id}`]: { x: drag.x + event.clientX - drag.px, y: drag.y + event.clientY - drag.py } }));
  }
  async function endDrag(event: React.PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    const x = drag.x + event.clientX - drag.px, y = drag.y + event.clientY - drag.py;
    await send("move", { kind: drag.kind, id: drag.id, x, y });
    setLocalPositions((current) => { const next = { ...current }; delete next[`${drag.kind}:${drag.id}`]; return next; });
  }
  const election = data?.election;
  const candidates = data?.candidates ?? [];
  const notes = data?.notes ?? [];
  const nominations = data?.nominations ?? [];
  const myNominations = nominations.filter((item) => item.user_id === data?.userId);
  const cart = data?.cart ?? [];
  const selected = candidates.filter((item) => election?.selected_ids?.includes(item.id));
  const round = data?.activeRound;
  const canVote = data?.member && round && ((election?.status === "voting" && round.round === 0) || (election?.status === "runoff" && round.round > 0));
  const canEditNomination = election?.status === "setup";
  const memberIds = memberDraft ?? data?.memberIds ?? [];
  const canStartVote = election?.status === "setup" && memberDraft === null && candidates.length >= 6 && (data?.membersCount ?? 0) > 0;
  return <main className="mx-auto flex h-dvh max-w-[1600px] flex-col overflow-hidden px-4 py-5 md:px-8">
    <header className="mb-4 flex flex-wrap items-end justify-between gap-4">
      <div><Link href="/" className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ChevronLeft className="size-4" aria-hidden="true" />홈</Link><h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">6기 투표</h1></div>
      <div className="flex items-center gap-2">
        {data?.member && election?.status === "setup" && <Button type="button" onClick={() => { setEditingCandidateId(null); setNominationOpen(true); }}>발제 등록하기</Button>}
        {data?.admin && <Button type="button" variant="outline" size="icon" aria-label="운영 설정" title="운영 설정" onClick={() => setSettingsOpen(true)}><Settings2 aria-hidden="true" /></Button>}
      </div>
    </header>
    {!data && <p role="status" className="py-16 text-muted-foreground">책장을 여는 중…</p>}
    {data && !election && <section className="border-t border-border py-16"><h2 className="text-xl font-semibold">아직 6기 투표가 열리지 않았습니다.</h2>{data.admin && <p className="mt-2 text-sm text-muted-foreground">상단 설정에서 투표를 만들 수 있습니다.</p>}</section>}
    {data && election && !data.member && !data.admin && <p className="border-t border-border py-16">6기 참여자로 지정된 회원만 이 공간을 이용할 수 있습니다.</p>}
    {data && election && (data.member || data.admin) && <nav aria-label="6기 투표 화면" className="mb-5 flex shrink-0 items-center gap-1 border-b border-border">
      <button type="button" aria-current={view === "board" ? "page" : undefined} onClick={() => goToView("board")} className={`border-b-2 px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${view === "board" ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>후보 책장</button>
      {(election.status === "voting" || election.status === "runoff") && <button type="button" aria-current={view === "vote" ? "page" : undefined} onClick={() => goToView("vote")} className={`border-b-2 px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${view === "vote" ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>투표하기</button>}
      {(election.status === "closed" || election.status === "final") && <button type="button" aria-current={view === "results" ? "page" : undefined} onClick={() => goToView("results")} className={`border-b-2 px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${view === "results" ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>결과 보기</button>}
      <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">{election.status === "setup" ? "발제 진행 중" : election.status === "voting" ? "본투표 진행 중" : election.status === "runoff" ? "결선 진행 중" : election.status === "closed" ? "결선 준비 중" : "결과 공개 중"}</span>
    </nav>}
    {data && election && (data.member || data.admin) && view === "board" && <div className={`grid min-h-0 flex-1 items-stretch gap-6 overflow-y-auto xl:overflow-hidden ${data.member ? "xl:grid-cols-[minmax(0,1fr)_310px]" : ""}`}>
      <div className="flex min-h-0 min-w-0 flex-col gap-6 xl:overflow-y-auto">

        <section className="relative flex min-h-[300px] flex-1 flex-col">
          {data.member && <button type="button" aria-label="자유 스티커 추가" title="자유 스티커 추가" className="absolute bottom-4 right-4 z-20 flex size-9 items-center justify-center rounded-lg border border-border bg-card text-primary shadow-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={(event) => openNoteComposer("", event.currentTarget)}><StickyNote className="size-5" aria-hidden="true" /></button>}
          <div ref={canvasRef} className="relative min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-secondary"><div className="relative min-h-[1100px] min-w-[2000px] p-5">
            {GENRES.map((genre, index) => <div key={genre} className="pointer-events-none absolute inset-y-0 border-border pl-4 pt-4 not-first:border-l" style={{ left: 4 + index * 380, width: 380 }}><span className="text-xl font-semibold">{genre}</span><span className="ml-2 text-sm tabular-nums text-muted-foreground">{candidates.filter((item) => item.representative_genre === genre).length}권</span></div>)}
            {candidates.length === 0 && <p className="absolute left-5 top-[72px] max-w-72 text-sm text-muted-foreground">아직 발제된 책이 없습니다. 발제를 등록하면 분야별로 이곳에 놓입니다.</p>}
            {candidates.map((item) => {
              const pos = localPositions[`candidate:${item.id}`] ?? item;
              const owners = nominations.filter((nomination) => nomination.candidate_id === item.id).map((nomination) => nomination.user_id);
              const backgroundColor = owners.length === 1 ? data.nominatorColors?.[owners[0]] ?? "#ffffff" : "#ffffff";
              const cover = <BookThumb url={item.thumbnail_url} />;
              return <article key={item.id} className={cn("absolute w-[220px] rounded-md px-3 pb-2 pt-8 shadow-sm ring-1 ring-foreground/10", localPositions[`candidate:${item.id}`] && "z-10 ring-foreground/30")} style={{ left: 20 + pos.x, top: 72 + pos.y, backgroundColor }}>
                <button type="button" aria-label={`${item.title} 드래그`} className="absolute right-1 top-1 flex size-6 cursor-grab items-center justify-center rounded-sm text-foreground/60 touch-none hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing" onPointerDown={(event) => startDrag(event, "candidate", item.id, item.x, item.y)} onPointerMove={moveDrag} onPointerUp={endDrag}><GripVertical className="size-4" aria-hidden="true" /></button>
                <div className="flex gap-3">
                  {item.book_url ? <a href={item.book_url} target="_blank" rel="noopener noreferrer" aria-label={`${item.title} 책 정보`} className="shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{cover}</a> : cover}
                  <div className="min-w-0"><h3 className="line-clamp-2 text-sm font-semibold">{item.title}</h3><p className="mt-1 text-xs text-foreground/70">{item.author}</p></div>
                </div>
                <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-foreground/80">{nominations.filter((nomination) => nomination.candidate_id === item.id).map((nomination) => nomination.reason).join(" · ")}</p>
                {data.member && <button type="button" aria-label={`${item.title}에 메모 남기기`} title="메모 남기기" className="mt-2 flex size-7 items-center justify-center rounded text-primary hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={(event) => openNoteComposer(item.id, event.currentTarget)}><MessageSquarePlus className="size-4" aria-hidden="true" /></button>}
              </article>;
            })}
            {notes.map((item) => { const candidate = candidates.find((book) => book.id === item.candidate_id); const movedBook = candidate ? localPositions[`candidate:${candidate.id}`] : null; const pos = localPositions[`note:${item.id}`] ?? { x: item.x + (movedBook && candidate ? movedBook.x - candidate.x : 0), y: item.y + (movedBook && candidate ? movedBook.y - candidate.y : 0) }; return <div key={item.id} className="absolute w-[150px] rounded-sm bg-amber-100 p-2 text-sm text-amber-950 shadow-sm" style={{ left: 20 + pos.x, top: 72 + pos.y }}><button type="button" aria-label="메모 이동" className="absolute right-1 top-1 flex size-5 cursor-grab items-center justify-center rounded text-xs text-amber-800 touch-none hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-800 active:cursor-grabbing" onPointerDown={(event) => startDrag(event, "note", item.id, item.x, item.y)} onPointerMove={moveDrag} onPointerUp={endDrag}><GripVertical className="size-4" aria-hidden="true" /></button>{item.user_id === data.userId && <button type="button" aria-label="메모 삭제" className="absolute right-7 top-1 flex size-5 items-center justify-center rounded text-amber-800 hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-800" onClick={() => deleteNote(item.id)}><Trash2 className="size-3" /></button>}<p className={`whitespace-pre-wrap break-words ${item.user_id === data.userId ? "pr-10" : "pr-4"}`}>{item.body}</p>{item.candidate_id && <p className="mt-1 break-words text-xs text-amber-800">{candidates.find((c) => c.id === item.candidate_id)?.title}</p>}</div>; })}
          </div></div>
        </section>
      </div>
      {data.member && <aside className="min-h-0 space-y-5 xl:overflow-y-auto">
        {data.member && <section className="border-t border-border pt-4 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0">
          <h2 className="text-xl font-semibold">내 발제</h2>
          <p className="mt-1 text-xs text-muted-foreground">서로 다른 분야에서 최대 3권 · 현재 {myNominations.length}권</p>
          {myNominations.length === 0 && <p className="mt-3 text-sm text-muted-foreground">아직 발제한 책이 없습니다.</p>}
          <div className="mt-4 divide-y divide-border">{myNominations.map((item) => {
            const candidate = candidates.find((book) => book.id === item.candidate_id);
            if (!candidate) return null;
            return <div key={item.candidate_id} className="py-4">
              <div className="flex gap-3"><BookThumb url={candidate.thumbnail_url} className="w-12" /><div className="min-w-0"><p className="truncate text-sm font-medium">{candidate.title}</p><p className="text-xs text-muted-foreground">{item.genre} · {candidate.author}</p></div></div>
              <p className="mt-2 whitespace-pre-wrap break-words text-xs text-muted-foreground">{item.reason}</p>
              {canEditNomination && <div className="mt-2 flex gap-3 text-xs"><button type="button" className="text-primary hover:underline" onClick={() => { setEditingCandidateId(item.candidate_id); setBook({ title: candidate.title, author: candidate.author, genre: item.genre, reason: item.reason, thumbnailUrl: candidate.thumbnail_url ?? "", bookUrl: candidate.book_url ?? "" }); setNominationOpen(true); }}>수정</button><button type="button" className="text-destructive hover:underline" onClick={() => deleteNomination(item.candidate_id, candidate.title)}>삭제</button></div>}
            </div>;
          })}</div>
        </section>}
      </aside>}
    </div>}
    {data && election && (data.member || data.admin) && view === "vote" && (election.status === "voting" || election.status === "runoff") && <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1"><CohortBallotPanel books={candidates} nominations={nominations} round={round ?? null} draft={draft} ballot={data.ballot ?? []} turnout={data.turnout ?? 0} membersCount={data.membersCount ?? 0} busy={busy} canVote={Boolean(canVote)} onToggle={toggle} onSubmit={async () => { if (await send("vote", { candidateIds: draft })) toast.success("투표가 저장되었습니다."); }} /></div>}
    {data && election && (data.member || data.admin) && view === "results" && (election.status === "closed" || election.status === "final") && <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1"><CohortResultsPanel status={election.status} books={candidates} cutoffCandidates={data.cutoffCandidates ?? []} revealedGroups={data.revealedGroups ?? []} revealable={Boolean(data.revealable)} scheduleRegistered={Boolean(election.schedule_registered_at)} selectedCount={selected.length} admin={data.admin} busy={busy} onStartRunoff={() => void send("startRunoff")} onReveal={() => void send("reveal")} onSchedule={() => setScheduleOpen(true)} /></div>}
    <Dialog open={nominationOpen} onOpenChange={setNominationOpen}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>발제 등록하기</DialogTitle><DialogDescription>책을 검색하거나 보관함에서 골라 발제하세요.</DialogDescription></DialogHeader>
        {data?.member && election && <div className="space-y-4"><p className="mt-1 text-xs text-muted-foreground">추천받은 책도 담아 두었다가 발제할 수 있습니다.</p><div className="mt-4 space-y-2">{cart.map((item) => <div key={`${item.title}-${item.author}`} className="flex items-center rounded-md bg-muted"><button type="button" className="flex min-w-0 flex-1 items-center gap-2 p-2 text-left text-sm hover:bg-accent" onClick={() => { setEditingCandidateId(null); setBook({ title: item.title, author: item.author, genre: "인문", reason: "", thumbnailUrl: item.thumbnail_url ?? "", bookUrl: item.book_url ?? "" }); }}>{item.thumbnail_url ? <Image src={item.thumbnail_url} alt="" width={32} height={44} unoptimized className="h-11 w-8 shrink-0 rounded object-cover" /> : <span className="flex h-11 w-8 shrink-0 items-center justify-center rounded bg-background text-xs">책</span>}<span className="min-w-0"><span className="block truncate">{item.title}</span><span className="block truncate text-xs text-muted-foreground">{item.author}</span></span></button><button type="button" aria-label={`${item.title} 후보 보관함에서 제거`} className="px-3 text-xs text-muted-foreground hover:text-destructive" onClick={() => send("cart", { title: item.title, author: item.author, remove: true })}>×</button></div>)}</div><div className="mt-4 space-y-3">
          <KakaoBookPicker onSelect={(item) => setBook({ title: item.title, author: item.authors.join(", ") || "저자 미상", genre: book.genre, reason: book.reason, thumbnailUrl: item.thumbnailUrl ?? "", bookUrl: item.bookUrl ?? "" })} />
          {book.title && <div className="flex gap-3 rounded-md border border-border bg-background p-3">
            {book.thumbnailUrl ? <Image src={book.thumbnailUrl} alt="" width={56} height={80} unoptimized className="h-20 w-14 shrink-0 rounded object-cover" /> : <div className="flex h-20 w-14 shrink-0 items-center justify-center rounded bg-muted text-xs text-muted-foreground">표지 없음</div>}
            <div className="min-w-0"><p className="text-sm font-semibold">{book.title}</p><p className="mt-1 text-xs text-muted-foreground">{book.author}</p><p className="mt-2 text-xs text-primary">선택한 도서</p></div>
          </div>}
          <Button type="button" variant="outline" disabled={busy || !book.title} className="w-full" onClick={() => send("cart", book)}>후보 보관함에 담기</Button>
        </div>
        {canEditNomination && <div className="mt-4 border-t border-border pt-4">{editingCandidateId && <div className="mb-2 flex items-center justify-between text-xs text-primary"><span>발제 수정 중</span><button type="button" className="hover:underline" onClick={() => { setEditingCandidateId(null); setBook({ title: "", author: "", genre: "인문", reason: "", thumbnailUrl: "", bookUrl: "" }); }}>취소</button></div>}<select aria-label="발제 분야" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={book.genre} onChange={(e) => setBook({ ...book, genre: e.target.value })}>{GENRES.map((genre) => <option key={genre}>{genre}</option>)}</select><Textarea className="mt-2" placeholder="이 책을 함께 읽고 싶은 이유" aria-label="발제 이유" value={book.reason} onChange={(e) => setBook({ ...book, reason: e.target.value })} /><Button type="button" className="mt-2 w-full" disabled={busy || !book.reason.trim() || !book.title} onClick={saveNomination}>{editingCandidateId ? "수정 저장" : "실제 발제하기"}</Button></div>}</div>}
      </DialogContent>
    </Dialog>
    <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>운영 설정</DialogTitle>
          <DialogDescription>현재 단계에 필요한 작업을 진행합니다.</DialogDescription>
        </DialogHeader>
        {data?.admin && !election && <div className="space-y-4 py-2"><p className="text-sm leading-6 text-muted-foreground">6기 투표를 만들면 참여자를 지정하고 책을 발제할 수 있습니다. 발제 마감은 투표를 시작할 때 이루어집니다.</p><Button type="button" disabled={busy} onClick={() => void runAdminAction("create")}>6기 투표 만들기</Button></div>}
        {data?.admin && election?.status === "setup" && <div className="space-y-6 py-2">
          <section aria-labelledby="members-heading">
            <div className="flex items-baseline justify-between gap-3"><h3 id="members-heading" className="font-semibold">6기 참여자</h3><span className="text-sm tabular-nums text-muted-foreground">{memberIds.length}명 선택</span></div>
            <p className="mt-1 text-sm text-muted-foreground">투표를 시작하면 참여자 명단이 확정됩니다.</p>
            <div className="mt-3 max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2">{data.users?.map((item) => <label key={item.id} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-muted focus-within:ring-2 focus-within:ring-ring"><input type="checkbox" name="cohortMembers" checked={memberIds.includes(item.id)} onChange={() => void toggleMember(item.id)} className="size-4 accent-primary" />{item.nickname}</label>)}</div>
          </section>
          <section aria-labelledby="start-heading" className="border-t border-border pt-5"><h3 id="start-heading" className="font-semibold">투표 시작</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">후보 {candidates.length}권 · 참여자 {memberIds.length}명. 시작과 동시에 발제를 마감하고 책을 분야별로 정렬합니다.</p><Button type="button" className="mt-4 w-full" disabled={busy || !canStartVote} onClick={() => void runAdminAction("startVote", "발제를 마감하고 투표를 시작할까요? 시작 후에는 참여자 명단과 발제를 바꿀 수 없습니다.")}>투표 시작</Button>{!canStartVote && memberDraft === null && <p className="mt-2 text-xs text-muted-foreground">후보 6권 이상과 참여자 1명 이상이 필요합니다.</p>}</section>
        </div>}
        {data?.admin && (election?.status === "voting" || election?.status === "runoff") && <div className="space-y-5 py-2"><div className="rounded-lg bg-muted p-4"><p className="text-sm text-muted-foreground">실시간 참여 현황</p><p className="mt-1 text-xl font-semibold tabular-nums">{data.turnout ?? 0}/{data.membersCount ?? 0}명 완료</p></div>{data.participation && <details className="rounded-lg border border-border p-4 text-sm"><summary className="cursor-pointer font-medium">회원별 제출 여부 확인</summary><ul className="mt-3 space-y-2">{data.participation.map((item) => <li key={item.userId} className="flex justify-between gap-3"><span>{data.users?.find((user) => user.id === item.userId)?.nickname ?? "회원"}</span><span className="text-muted-foreground">{item.voted ? "제출" : "대기"}</span></li>)}</ul></details>}<Button type="button" className="w-full" variant="outline" disabled={busy} onClick={() => void runAdminAction(election.status === "voting" ? "close" : "closeRunoff", "투표를 종료할까요? 종료 후에는 회원이 선택을 수정할 수 없습니다.")}>{election.status === "voting" ? "본투표 종료" : "결선 종료"}</Button></div>}
        {data?.admin && (election?.status === "closed" || election?.status === "final") && <div className="space-y-4 py-2"><p className="text-sm leading-6 text-muted-foreground">{election.status === "closed" ? "동점 후보의 결선 투표가 필요합니다." : "결과 화면에서 순위를 공개하고 선정 도서의 일정을 등록할 수 있습니다."}</p><Button type="button" onClick={() => { setSettingsOpen(false); goToView("results"); }}>결과 화면 보기</Button></div>}
        {data?.admin && election && <CohortResetSection scheduleRegistered={Boolean(election.schedule_registered_at)} busy={busy} onReset={() => void resetElection(election.id)} />}
      </DialogContent>
    </Dialog>
    <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain sm:max-w-xl">
        <DialogHeader><DialogTitle>선정 도서 일정 등록</DialogTitle><DialogDescription>여섯 권의 날짜를 입력한 뒤 한 번에 등록합니다. 장소를 비우면 직전 모임 장소를 사용합니다.</DialogDescription></DialogHeader>
        <div className="space-y-4 py-2">{selected.map((item, index) => <label key={item.id} className="block text-sm font-medium"><span className="mb-1 block truncate">{index + 1}. {item.title}</span><Input type="datetime-local" name={`schedule-${item.id}`} value={scheduleDates[item.id] ?? ""} onChange={(event) => setScheduleDates((current) => ({ ...current, [item.id]: event.target.value }))} /></label>)}<label className="block text-sm font-medium">장소 (선택)<Input className="mt-1" name="schedule-place" autoComplete="off" value={place} onChange={(event) => setPlace(event.target.value)} placeholder="예: 지난 모임 장소…" /></label><Button type="button" className="w-full" disabled={busy || selected.length !== 6 || selected.some((item) => !scheduleDates[item.id])} onClick={async () => { if (await send("schedule", { candidateIds: selected.map((item) => item.id), dates: selected.map((item) => kstIso(scheduleDates[item.id])), place })) { setScheduleOpen(false); toast.success("6권의 일정이 등록되었습니다."); } }}>{busy ? "등록 중…" : "6권 일정 등록"}</Button></div>
      </DialogContent>
    </Dialog>
    {noteOpen && typeof document !== "undefined" && createPortal(<>
      <div className="fixed inset-0 z-40" aria-hidden="true" onPointerDown={closeNoteComposer} />
      <div role="dialog" aria-label={note.candidateId ? "책 메모 작성" : "자유 스티커 작성"} className="fixed z-50 max-h-[calc(100dvh-24px)] w-80 max-w-[calc(100vw-24px)] overflow-y-auto rounded-xl border border-border bg-card p-4 shadow-xl" style={notePosition}>
        <div className="mb-3 flex items-start justify-between gap-3"><div><p className="text-sm font-semibold">{note.candidateId ? candidates.find((item) => item.id === note.candidateId)?.title ?? "책 메모" : "자유 스티커"}</p><p className="mt-1 text-xs text-muted-foreground">{note.candidateId ? "이 책 옆에 메모를 붙입니다." : "캔버스에 스티커를 붙입니다."}</p></div><button type="button" aria-label="닫기" className="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted" onClick={closeNoteComposer}><X className="size-4" /></button></div>
        <Textarea ref={noteInputRef} aria-label="메모 내용" placeholder="생각이나 이모지" value={note.body} maxLength={1000} onChange={(event) => setNote((current) => ({ ...current, body: event.target.value }))} className="min-h-24 resize-y" />
        <div className="mt-3 flex justify-end"><Button type="button" size="sm" disabled={busy || !note.body.trim()} onClick={saveNote}>메모 추가</Button></div>
      </div>
    </>, document.body)}
  </main>;
}
