import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@supabase/admin";
import { getSessionUser } from "@/lib/auth";
import { ballotId, bookKey, countVotes, GENRES, rankGroups } from "@/features/cohort-vote/lib";

export const dynamic = "force-dynamic";
const COHORT = 6;
const fail = (message: string, status = 400) => NextResponse.json({ message }, { status });
const str = (value: unknown) => typeof value === "string" ? value.trim() : "";
const safeUrl = (value: unknown) => { const url = str(value); return /^https?:\/\//i.test(url) && url.length <= 2048 ? url : null; };
const ids = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const same = (a: string[], b: string[]) => a.length === b.length && new Set(a).size === a.length && a.every((item) => b.includes(item));

async function context() {
  const user = await getSessionUser();
  if (!user || user.isDeactivated || user.role === "pending") return null;
  const db = createSupabaseAdminClient();
  const { data: election, error } = await db.from("cohort_elections").select("*").eq("cohort", COHORT).maybeSingle();
  if (error) throw error;
  const member = election ? (await db.from("cohort_election_members").select("user_id").eq("election_id", election.id).eq("user_id", user.id).maybeSingle()).data !== null : false;
  return { db, user, election, member, admin: user.role === "admin" };
}

async function tally(db: ReturnType<typeof createSupabaseAdminClient>, electionId: string, round: number, candidateIds: string[]) {
  const { data, error } = await db.from("cohort_vote_ballots").select("candidate_ids").eq("election_id", electionId).eq("round", round);
  if (error) throw error;
  return countVotes(candidateIds, data ?? []);
}

export async function GET() {
  try {
    const ctx = await context();
    if (!ctx) return fail("로그인이 필요합니다.", 401);
    const { db, user, member, admin } = ctx;
    const users = admin ? (await db.from("users").select("id,nickname").in("role", ["member", "admin"]).eq("is_deactivated", false).order("nickname")).data ?? [] : undefined;
    if (!ctx.election) return NextResponse.json({ election: null, admin, member: false, users });
    const election = ctx.election;
    const electionId = election.id;
    if (!member && !admin) return NextResponse.json({ election: { status: election.status }, admin, member: false });
    const [membersRes, candidatesRes, nominationsRes, colorsRes, notesRes, cartRes, roundsRes] = await Promise.all([
      db.from("cohort_election_members").select("user_id").eq("election_id", electionId),
      db.from("cohort_book_candidates").select("*").eq("election_id", electionId),
      db.from("cohort_book_nominations").select("candidate_id,user_id,genre,reason").eq("election_id", electionId),
      db.from("cohort_nominator_colors").select("user_id,color").eq("election_id", electionId),
      db.from("cohort_canvas_notes").select("*").eq("election_id", electionId).order("created_at"),
      db.from("cohort_book_cart").select("*").eq("election_id", electionId).eq("user_id", user.id),
      db.from("cohort_vote_rounds").select("*").eq("election_id", electionId).order("round"),
    ]);
    if (colorsRes.error) throw colorsRes.error;
    const members = membersRes.data ?? [];
    const candidates = candidatesRes.data ?? [];
    const rounds = roundsRes.data ?? [];
    const activeRound = rounds.find((item) => item.round === election.current_round);
    const ballotKey = member && activeRound ? ballotId(electionId, election.current_round, user.id) : null;
    const ballot = ballotKey ? (await db.from("cohort_vote_ballots").select("candidate_ids").eq("election_id", electionId).eq("round", election.current_round).eq("ballot_id", ballotKey).maybeSingle()).data : null;
    const turnout = activeRound ? (await db.from("cohort_vote_ballots").select("ballot_id", { count: "exact", head: true }).eq("election_id", electionId).eq("round", election.current_round)).count ?? 0 : 0;
    const participation = admin && activeRound ? await Promise.all(members.map(async (item) => ({ userId: item.user_id, voted: Boolean((await db.from("cohort_vote_ballots").select("ballot_id").eq("election_id", electionId).eq("round", election.current_round).eq("ballot_id", ballotId(electionId, election.current_round, item.user_id)).maybeSingle()).data) }))) : undefined;
    const mainRound = rounds.find((item) => item.round === 0);
    const counts = mainRound && election.status !== "voting" && election.status !== "setup" ? await tally(db, electionId, 0, candidates.map((item) => item.id)) : [];
    const groups = rankGroups(counts).map((group) => ({ ...group, ids: group.ids.filter((id) => (election.selected_ids ?? []).includes(id)) })).filter((group) => group.ids.length).reverse();
    const revealed = groups.slice(0, election.reveal_step);
    // 공개 전 당선작을 알 수 있는 열은 응답에 넣지 않는다. 전체 선정 목록은 일정을 등록하는 운영자만 받는다.
    const visibleElection = {
      id: election.id, status: election.status, nomination_deadline: election.nomination_deadline,
      vote_starts_at: election.vote_starts_at, current_round: election.current_round, reveal_step: election.reveal_step,
      schedule_registered_at: election.schedule_registered_at,
      selected_ids: admin ? election.selected_ids : revealed.flatMap((group) => group.ids),
    };
    return NextResponse.json({ election: visibleElection, userId: user.id, admin, member, users, memberIds: admin ? members.map((item) => item.user_id) : undefined, membersCount: members.length, participation, candidates, nominations: nominationsRes.data ?? [], nominatorColors: Object.fromEntries((colorsRes.data ?? []).map((item) => [item.user_id, item.color])), notes: notesRes.data ?? [], cart: cartRes.data ?? [], ballot: ballot?.candidate_ids ?? [], turnout, activeRound, cutoffCandidates: election.cutoff_candidates, revealedGroups: revealed, revealable: groups.length > election.reveal_step, results: election.status === "voting" || election.status === "setup" ? [] : counts.filter((item) => revealed.some((group) => group.ids.includes(item.id))) });
  } catch (error) { console.error("cohort vote GET", error); return fail("투표 정보를 불러오지 못했습니다.", 500); }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await context();
    if (!ctx) return fail("로그인이 필요합니다.", 401);
    const { db, user, member, admin } = ctx;
    const body = await request.json() as Record<string, unknown>;
    const action = str(body.action);
    if (action === "create" && admin && !ctx.election) {
      const { error } = await db.from("cohort_elections").insert({ cohort: COHORT });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    if (!ctx.election) return fail("6기 투표를 먼저 만들어 주세요.", 404);
    const election = ctx.election;
    const electionId = election.id as string;
    if (action === "members" && admin && election.status === "setup") {
      const userIds = [...new Set(ids(body.userIds))];
      const valid = (await db.from("users").select("id").in("id", userIds.length ? userIds : ["00000000-0000-0000-0000-000000000000"]).in("role", ["member", "admin"]).eq("is_deactivated", false)).data ?? [];
      if (valid.length !== userIds.length) return fail("승인된 회원만 지정할 수 있습니다.");
      const { error } = await db.rpc("set_cohort_members", { p_election_id: electionId, p_user_ids: userIds });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    if (action === "reset" && admin) {
      if (str(body.electionId) !== electionId) return fail("투표가 이미 바뀌었습니다. 화면을 새로고침한 뒤 다시 확인해 주세요.", 409);
      if (election.schedule_registered_at) return fail("모임 일정이 등록되어 초기화할 수 없습니다.", 409);
      const { error } = await db.rpc("reset_cohort_vote", { p_election_id: electionId });
      if (error) {
        console.error("cohort vote reset", error);
        return fail("투표를 초기화하지 못했습니다. 현재 상태를 확인한 뒤 다시 시도해 주세요.", 409);
      }
      return NextResponse.json({ ok: true });
    }
    if (action === "startVote" && admin && election.status === "setup") {
      const { error } = await db.rpc("start_cohort_vote", { p_election_id: electionId });
      if (error) return fail("후보 6권 이상과 참여자 1명 이상이 준비되어야 투표를 시작할 수 있습니다.", 409);
      return NextResponse.json({ ok: true });
    }
    if (!member && !(admin && ["genre", "move", "close", "reveal", "startRunoff", "closeRunoff", "schedule"].includes(action))) return fail("6기 참여자만 이용할 수 있습니다.", 403);
    if (action === "cart") {
      const title = str(body.title), author = str(body.author);
      if (!title || !author) return fail("책 제목과 저자가 필요합니다.");
      const key = bookKey(title, author);
      const result = body.remove ? await db.from("cohort_book_cart").delete().eq("election_id", electionId).eq("user_id", user.id).eq("book_key", key) : await db.from("cohort_book_cart").upsert({ election_id: electionId, user_id: user.id, book_key: key, title, author, thumbnail_url: safeUrl(body.thumbnailUrl), book_url: safeUrl(body.bookUrl) }, { onConflict: "election_id,user_id,book_key" });
      if (result.error) throw result.error;
      return NextResponse.json({ ok: true });
    }
    if (action === "nominate") {
      if (election.status !== "setup") return fail("발제가 마감되었습니다.", 409);
      const title = str(body.title), author = str(body.author), genre = str(body.genre), reason = str(body.reason);
      if (!title || !author || !reason || title.length > 300 || author.length > 200 || reason.length > 2000 || !GENRES.includes(genre as (typeof GENRES)[number])) return fail("책, 분야, 발제 이유를 입력해 주세요.");
      const existing = (await db.from("cohort_book_nominations").select("genre").eq("election_id", electionId).eq("user_id", user.id)).data ?? [];
      if (existing.length >= 3 || existing.some((item) => item.genre === genre)) return fail("한 사람은 서로 다른 분야에서 최대 3권을 발제할 수 있습니다.");
      const { error } = await db.rpc("nominate_cohort_book", {
        p_election_id: electionId, p_user_id: user.id, p_book_key: bookKey(title, author),
        p_title: title, p_author: author, p_thumbnail_url: safeUrl(body.thumbnailUrl),
        p_book_url: safeUrl(body.bookUrl), p_genre: genre, p_reason: reason,
      });
      if (error) return fail(error.code === "23505" ? "이미 발제한 책이거나 분야입니다." : "발제를 저장하지 못했습니다.", error.code === "23505" ? 409 : 500);
      return NextResponse.json({ ok: true });
    }
    if (action === "updateNomination" || action === "deleteNomination") {
      if (election.status !== "setup") return fail("발제가 마감되었습니다.", 409);
      const candidateId = str(body.candidateId);
      if (!candidateId) return fail("수정할 발제를 선택해 주세요.");
      if (action === "deleteNomination") {
        const { error } = await db.rpc("delete_cohort_nomination", { p_election_id: electionId, p_user_id: user.id, p_candidate_id: candidateId });
        if (error) return fail("발제를 삭제하지 못했습니다. 본인의 발제인지 확인해 주세요.", 409);
        return NextResponse.json({ ok: true });
      }
      const title = str(body.title), author = str(body.author), genre = str(body.genre), reason = str(body.reason);
      if (!title || !author || !reason || title.length > 300 || author.length > 200 || reason.length > 2000 || !GENRES.includes(genre as (typeof GENRES)[number])) return fail("책, 분야, 발제 이유를 입력해 주세요.");
      const { error } = await db.rpc("update_cohort_nomination", {
        p_election_id: electionId, p_user_id: user.id, p_candidate_id: candidateId,
        p_book_key: bookKey(title, author), p_title: title, p_author: author,
        p_thumbnail_url: safeUrl(body.thumbnailUrl), p_book_url: safeUrl(body.bookUrl),
        p_genre: genre, p_reason: reason,
      });
      if (error) return fail(error.code === "23505" ? "이미 발제한 책이거나 분야입니다." : "발제를 수정하지 못했습니다.", 409);
      return NextResponse.json({ ok: true });
    }
    if (action === "genre" && admin && election.status === "setup") {
      const genre = str(body.genre);
      if (!GENRES.includes(genre as (typeof GENRES)[number])) return fail("분야가 올바르지 않습니다.");
      const position = election.grouped_at ? {
        x: GENRES.indexOf(genre as (typeof GENRES)[number]) * 380,
        y: ((await db.from("cohort_book_candidates").select("id", { count: "exact", head: true }).eq("election_id", electionId).eq("representative_genre", genre).neq("id", str(body.candidateId))).count ?? 0) * 240,
      } : {};
      const { error } = await db.from("cohort_book_candidates").update({ representative_genre: genre, ...position }).eq("election_id", electionId).eq("id", str(body.candidateId));
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    if (action === "note") {
      const noteId = str(body.noteId), candidateId = str(body.candidateId) || null;
      const candidate = candidateId ? (await db.from("cohort_book_candidates").select("id,x,y").eq("id", candidateId).eq("election_id", electionId).maybeSingle()).data : null;
      if (candidateId && !candidate) return fail("연결할 책을 찾지 못했습니다.");
      if (noteId) {
        if (!str(body.body) || str(body.body).length > 1000) return fail("메모는 1~1000자로 입력해 주세요.");
        const { error } = await db.from("cohort_canvas_notes").update({ body: str(body.body), x: Number(body.x), y: Number(body.y) }).eq("id", noteId).eq("election_id", electionId).eq("user_id", user.id);
        if (error) throw error;
      } else {
        const text = str(body.body);
        if (!text || text.length > 1000) return fail("메모는 1~1000자로 입력해 주세요.");
        const linkedCount = candidate ? (await db.from("cohort_canvas_notes").select("id", { count: "exact", head: true }).eq("election_id", electionId).eq("candidate_id", candidate.id)).count ?? 0 : 0;
        const x = candidate ? candidate.x + 235 : Number(body.x) || 0;
        const y = candidate ? candidate.y + linkedCount * 90 : Number(body.y) || 0;
        const { error } = await db.from("cohort_canvas_notes").insert({ election_id: electionId, user_id: user.id, candidate_id: candidateId, body: text, x, y });
        if (error) throw error;
      }
      return NextResponse.json({ ok: true });
    }
    if (action === "deleteNote") {
      const noteId = str(body.noteId);
      if (!noteId) return fail("삭제할 메모를 선택해 주세요.");
      const { data, error } = await db.from("cohort_canvas_notes").delete()
        .eq("id", noteId).eq("election_id", electionId).eq("user_id", user.id)
        .select("id").maybeSingle();
      if (error) throw error;
      if (!data) return fail("본인이 작성한 메모만 삭제할 수 있습니다.", 403);
      return NextResponse.json({ ok: true });
    }
    if (action === "move") {
      if (!member) return fail("6기 참여자만 이동할 수 있습니다.", 403);
      if (!Number.isFinite(Number(body.x)) || !Number.isFinite(Number(body.y)) || Math.abs(Number(body.x)) > 10000 || Math.abs(Number(body.y)) > 10000) return fail("위치가 올바르지 않습니다.");
      const { error } = body.kind === "candidate"
        ? await db.rpc("move_cohort_candidate_with_notes", { p_election_id: electionId, p_candidate_id: str(body.id), p_x: Number(body.x), p_y: Number(body.y) })
        : body.kind === "note"
          ? await db.from("cohort_canvas_notes").update({ x: Number(body.x), y: Number(body.y) }).eq("id", str(body.id)).eq("election_id", electionId)
          : { error: new Error("invalid kind") };
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    if (action === "vote") {
      const roundNumber = Number(election.current_round);
      if ((roundNumber === 0 && election.status !== "voting") || (roundNumber > 0 && election.status !== "runoff")) return fail("현재 투표할 수 없습니다.", 409);
      const round = (await db.from("cohort_vote_rounds").select("*").eq("election_id", electionId).eq("round", roundNumber).single()).data;
      const choices = ids(body.candidateIds);
      if (!round || round.status !== "open" || choices.length !== round.seats || new Set(choices).size !== choices.length || !choices.every((id) => round.candidate_ids.includes(id))) return fail("선택한 책의 수나 후보를 확인해 주세요.");
      const { error } = await db.rpc("submit_cohort_ballot", { p_election_id: electionId, p_round: roundNumber, p_ballot_id: ballotId(electionId, roundNumber, user.id), p_candidate_ids: choices });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    if (action === "close" && admin && election.status === "voting") {
      const { error } = await db.rpc("close_cohort_round", { p_election_id: electionId });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    if (action === "startRunoff" && admin && election.status === "closed") {
      const { error } = await db.rpc("start_cohort_runoff", { p_election_id: electionId });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    if (action === "closeRunoff" && admin && election.status === "runoff") {
      const { error } = await db.rpc("close_cohort_round", { p_election_id: electionId });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    if (action === "reveal" && admin && election.status === "final") {
      const allCandidateIds = (await db.from("cohort_book_candidates").select("id").eq("election_id", electionId)).data?.map((item) => item.id) ?? [];
      const counts = await tally(db, electionId, 0, allCandidateIds);
      const groups = rankGroups(counts).filter((group) => group.ids.some((id) => election.selected_ids.includes(id))).reverse();
      if (election.reveal_step >= groups.length) return fail("모든 순위를 공개했습니다.");
      const { error } = await db.from("cohort_elections").update({ reveal_step: election.reveal_step + 1 }).eq("id", electionId).eq("reveal_step", election.reveal_step);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    if (action === "schedule" && admin && election.status === "final") {
      const candidateIds = ids(body.candidateIds);
      const dates = ids(body.dates);
      if (!same(candidateIds, election.selected_ids) || dates.length !== 6 || dates.some((date) => !Number.isFinite(Date.parse(date)))) return fail("선정된 여섯 권과 날짜를 확인해 주세요.");
      const previous = (await db.from("schedules").select("place").order("date", { ascending: false }).limit(1).maybeSingle()).data;
      const place = str(body.place) || previous?.place;
      if (!place) return fail("이전 장소가 없어 장소를 입력해 주세요.");
      const { error } = await db.rpc("register_cohort_schedules", { p_election_id: electionId, p_candidate_ids: candidateIds, p_dates: dates, p_place: place });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    return fail("현재 사용할 수 없는 작업입니다.", 403);
  } catch (error) { console.error("cohort vote POST", error); return fail("요청을 처리하지 못했습니다.", 500); }
}
