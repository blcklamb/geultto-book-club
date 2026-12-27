import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const db = new PGlite();
const member = "11111111-1111-4111-8111-111111111111";
const outsider = "22222222-2222-4222-8222-222222222222";
const election = "33333333-3333-4333-8333-333333333333";
const books = Array.from({ length: 7 }, (_, index) => `44444444-4444-4444-8444-${String(index + 1).padStart(12, "0")}`);
const check = (value, message) => { if (!value) throw new Error(message); };

await db.exec(`
  create role authenticated; create role service_role bypassrls; create role anon;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
  create table auth.users(id uuid primary key);
  create table public.users(id uuid primary key references auth.users(id), role text, is_deactivated boolean not null default false);
  create table public.schedules(id uuid primary key default gen_random_uuid(), date timestamptz not null, place text not null, book_title text not null, book_link text, genre_tag text, cohort integer);
  grant usage on schema auth to authenticated; grant usage on schema public to authenticated;
  grant execute on function auth.uid() to authenticated; grant select on public.users to authenticated;
  alter table public.users enable row level security;
  create policy own_user on public.users for select to authenticated using (id=auth.uid());
`);
await db.exec(fs.readFileSync(root + "/supabase/migrations/202612120000_cohort_book_vote.sql", "utf8"));
await db.exec(fs.readFileSync(root + "/supabase/migrations/202612120100_cohort_nomination_edits.sql", "utf8"));
await db.exec(fs.readFileSync(root + "/supabase/migrations/202612120200_cohort_canvas_note_follow.sql", "utf8"));
await db.exec(fs.readFileSync(root + "/supabase/migrations/202612120300_cohort_note_deletion.sql", "utf8"));
await db.exec(fs.readFileSync(root + "/supabase/migrations/202612120400_manual_cohort_vote_start.sql", "utf8"));
for (const id of [member, outsider]) {
  await db.query("insert into auth.users(id) values($1)", [id]);
  await db.query("insert into public.users(id,role) values($1,'member')", [id]);
}
await db.query("insert into public.cohort_elections(id,cohort,nomination_deadline,status) values($1,6,now()+interval '1 day','setup')", [election]);
await db.query("select public.set_cohort_members($1,$2)", [election, [member]]);
for (let index = 0; index < books.length; index++) {
  await db.query("insert into public.cohort_book_candidates(id,election_id,book_key,title,author,representative_genre) values($1,$2,$3,$4,'저자','문학')", [books[index], election, String(index), `책 ${index + 1}`]);
}
for (const [index, genre] of ["인문", "사회", "예술"].entries()) {
  await db.query("select public.nominate_cohort_book($1,$2,$3,$4,'저자',null,null,$5,'함께 읽고 싶습니다')", [election, member, String(index), `책 ${index + 1}`, genre]);
}
await db.exec(fs.readFileSync(root + "/supabase/migrations/202612120500_cohort_nominator_colors.sql", "utf8"));
await db.query("update public.cohort_elections set nomination_deadline=now()-interval '1 minute' where id=$1", [election]);
await db.exec(fs.readFileSync(root + "/supabase/migrations/202612120600_manual_nomination_close.sql", "utf8"));
check((await db.query("select nomination_deadline = 'infinity'::timestamptz as open from public.cohort_elections where id=$1", [election])).rows[0].open, "existing setup election must reopen nominations until manual start");
const memberColor = (await db.query("select color from public.cohort_nominator_colors where election_id=$1 and user_id=$2", [election, member])).rows[0].color;
check(/^#[0-9a-f]{6}$/.test(memberColor), "nominator must receive a pastel color");
check((await db.query("select color from public.cohort_nominator_colors where election_id=$1", [election])).rows.length === 1, "one nominator must keep one color across books");
let denied = false;
try { await db.query("select public.nominate_cohort_book($1,$2,'orphan','실패한 후보','저자',null,null,'과학','초과')", [election, member]); } catch { denied = true; }
check(denied, "fourth nomination must be rejected");
check((await db.query("select id from public.cohort_book_candidates where book_key='orphan'")).rows.length === 0, "failed nomination must not leave an orphan candidate");
await db.query("insert into public.cohort_canvas_notes(election_id,candidate_id,user_id,body,x,y) values($1,$2,$3,'책 옆 메모',235,0)", [election, books[0], member]);
await db.query("select public.move_cohort_candidate_with_notes($1,$2,100,50)", [election, books[0]]);
const movedNote = (await db.query("select x,y from public.cohort_canvas_notes where candidate_id=$1", [books[0]])).rows[0];
check(movedNote.x === 335 && movedNote.y === 50, "attached note must move with its book");

await db.exec(`select set_config('request.jwt.claim.sub','${member}',false); set role authenticated;`);
check((await db.query("select id from public.cohort_book_candidates")).rows.length === 7, "member must see board");
denied = false;
try { await db.query("select * from public.cohort_vote_ballots"); } catch { denied = true; }
check(denied, "member must not query raw ballots");
await db.exec(`select set_config('request.jwt.claim.sub','${outsider}',false);`);
check((await db.query("select id from public.cohort_book_candidates")).rows.length === 0, "outsider must not see board");
await db.exec("reset role; select set_config('request.jwt.claim.sub','',false);");

const editElection = "55555555-5555-4555-8555-555555555555";
await db.query("insert into public.cohort_elections(id,cohort) values($1,7)", [editElection]);
await db.query("select public.set_cohort_members($1,$2)", [editElection, [member, outsider]]);
const shared = (await db.query("select public.nominate_cohort_book($1,$2,'shared','공유 책','저자',null,null,'인문','원래 이유') as id", [editElection, member])).rows[0].id;
await db.query("select public.nominate_cohort_book($1,$2,'shared','공유 책','저자',null,null,'사회','다른 이유')", [editElection, outsider]);
const sharedColors = (await db.query("select user_id,color from public.cohort_nominator_colors where election_id=$1", [editElection])).rows;
check(sharedColors.length === 2 && sharedColors[0].color !== sharedColors[1].color, "nominators must receive distinct colors");
await db.query("select public.delete_cohort_nomination($1,$2,$3)", [editElection, member, shared]);
check((await db.query("select color from public.cohort_nominator_colors where election_id=$1 and user_id=$2", [editElection, member])).rows[0].color === sharedColors.find((row) => row.user_id === member).color, "color must survive nomination deletion");
check((await db.query("select id from public.cohort_book_candidates where id=$1", [shared])).rows.length === 1, "shared book must remain after one nomination is deleted");
check((await db.query("select user_id from public.cohort_book_nominations where candidate_id=$1", [shared])).rows[0].user_id === outsider, "other member nomination must remain");

const oldBook = (await db.query("select public.nominate_cohort_book($1,$2,'old','옛 책','저자',null,null,'예술','바꾸기 전') as id", [editElection, member])).rows[0].id;
await db.query("insert into public.cohort_canvas_notes(election_id,candidate_id,user_id,body) values($1,$2,$3,'남길 메모')", [editElection, oldBook, member]);
const replacement = (await db.query("select public.update_cohort_nomination($1,$2,$3,'new','새 책','새 저자','https://example.com/cover.jpg',null,'과학','바꾼 이유') as id", [editElection, member, oldBook])).rows[0].id;
check(replacement !== oldBook, "book edit must create the replacement candidate");
check((await db.query("select id from public.cohort_book_candidates where id=$1", [oldBook])).rows.length === 0, "orphaned old book must be removed");
check((await db.query("select id from public.cohort_canvas_notes where election_id=$1 and body='남길 메모'", [editElection])).rows.length === 0, "replaced book notes must be deleted with the book");
await db.query("select public.update_cohort_nomination($1,$2,$3,'new','새 책','새 저자',null,null,'문학','수정한 이유')", [editElection, member, replacement]);
const edited = (await db.query("select genre,reason from public.cohort_book_nominations where candidate_id=$1 and user_id=$2", [replacement, member])).rows[0];
check(edited.genre === "문학" && edited.reason === "수정한 이유", "genre and reason edits must be saved");
await db.query("insert into public.cohort_canvas_notes(election_id,candidate_id,user_id,body) values($1,$2,$3,'삭제할 메모')", [editElection, replacement, member]);
await db.query("select public.delete_cohort_nomination($1,$2,$3)", [editElection, member, replacement]);
check((await db.query("select id from public.cohort_book_candidates where id=$1", [replacement])).rows.length === 0, "last nomination delete must remove candidate");
check((await db.query("select id from public.cohort_canvas_notes where election_id=$1 and body='삭제할 메모'", [editElection])).rows.length === 0, "deleted book must remove attached notes");
await db.query("insert into public.cohort_canvas_notes(election_id,candidate_id,user_id,body,x,y) values($1,$2,$3,'정렬 메모',235,0)", [editElection, shared, outsider]);
await db.query("select public.move_cohort_candidate_with_notes($1,$2,100,50)", [editElection, shared]);
await db.query("update public.cohort_elections set nomination_deadline=now()-interval '1 minute' where id=$1", [editElection]);
await db.query("select public.group_cohort_candidates($1)", [editElection]);
const groupedNote = (await db.query("select x,y from public.cohort_canvas_notes where candidate_id=$1", [shared])).rows[0];
check(groupedNote.x === 235 && groupedNote.y === 0, "genre grouping must carry attached notes back beside the book");
await db.query("select public.set_cohort_members($1,$2)", [editElection, [member, outsider]]);
denied = false;
try { await db.query("select public.start_cohort_vote($1)", [editElection]); } catch { denied = true; }
check(denied, "manual start must require six candidates");
await db.query("update public.cohort_elections set status='voting' where id=$1", [editElection]);
denied = false;
try { await db.query("select public.delete_cohort_nomination($1,$2,$3)", [editElection, outsider, shared]); } catch { denied = true; }
check(denied, "nomination edits must stop after voting starts");

await db.exec(fs.readFileSync(root + "/supabase/migrations/202612120700_cohort_vote_reset.sql", "utf8"));
await db.exec(fs.readFileSync(root + "/supabase/migrations/202612120800_cohort_board_active_members.sql", "utf8"));
const boardTables = ["cohort_book_candidates", "cohort_book_nominations", "cohort_canvas_notes"];
const boardAccess = async (userId) => {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
  await db.exec("set role authenticated");
  const visible = [];
  for (const table of boardTables) visible.push((await db.query(`select 1 from public.${table} where election_id=$1`, [election])).rows.length > 0);
  await db.exec("reset role; select set_config('request.jwt.claim.sub','',false);");
  return visible;
};
const setUser = (id, role, deactivated) => db.query("update public.users set role=$2, is_deactivated=$3 where id=$1", [id, role, deactivated]);
check((await boardAccess(member)).every(Boolean), "active member must read the whole board");
check(!(await boardAccess(outsider)).some(Boolean), "member outside the election must not read the board");
await setUser(member, "member", true);
check(!(await boardAccess(member)).some(Boolean), "deactivated participant must not read the board");
await setUser(member, "pending", false);
check(!(await boardAccess(member)).some(Boolean), "participant demoted to pending must not read the board");
await setUser(member, "member", false);
await setUser(outsider, "admin", false);
check((await boardAccess(outsider)).every(Boolean), "active administrator must read the board without membership");
await setUser(outsider, "admin", true);
check(!(await boardAccess(outsider)).some(Boolean), "deactivated administrator must not read the board");
await setUser(outsider, "member", false);
const electionTables = ["cohort_election_members", "cohort_book_cart", "cohort_book_candidates", "cohort_book_nominations", "cohort_nominator_colors", "cohort_canvas_notes", "cohort_vote_rounds", "cohort_vote_ballots"];
const countRows = async (table, id) => (await db.query(`select count(*)::int as count from public.${table} where election_id=$1`, [id])).rows[0].count;
await db.query("insert into public.cohort_book_cart(election_id,user_id,book_key,title,author) values($1,$2,'cart','담은 책','저자')", [editElection, member]);
await db.query("insert into public.cohort_vote_rounds(election_id,round,seats,candidate_ids) values($1,0,1,$2)", [editElection, [shared]]);
await db.query("select public.submit_cohort_ballot($1,0,'anonymous-reset',$2)", [editElection, [shared]]);
for (const table of electionTables) check(await countRows(table, editElection) > 0, `${table} must have data before reset`);
const keptNominations = await countRows("cohort_book_nominations", election);
for (const role of ["authenticated", "anon"]) {
  denied = false;
  await db.exec(`set role ${role}`);
  try { await db.query("select public.reset_cohort_vote($1)", [editElection]); } catch { denied = true; }
  await db.exec("reset role");
  check(denied, `${role} must not reset voting directly`);
}
await db.query("select public.reset_cohort_vote($1)", [editElection]);
check((await db.query("select id from public.cohort_elections where id=$1", [editElection])).rows.length === 0, "reset must remove the election");
for (const table of electionTables) check(await countRows(table, editElection) === 0, `reset must clear ${table}`);
check(await countRows("cohort_book_nominations", election) === keptNominations && keptNominations > 0, "reset must not touch another election");
check((await db.query("select id from public.users")).rows.length === 2, "reset must keep user accounts");
await db.query("insert into public.cohort_elections(cohort) values(7)");
check((await db.query("select status from public.cohort_elections where cohort=7")).rows[0].status === "setup", "a new election must be creatable after reset");
denied = false;
try { await db.query("select public.reset_cohort_vote($1)", [editElection]); } catch { denied = true; }
check(denied, "resetting an already removed election must fail");

check((await db.query("select status from public.cohort_elections where id=$1", [election])).rows[0].status === "setup", "nominations must remain open before manual start");
await db.query("select public.start_cohort_vote($1)", [election]);
check((await db.query("select vote_starts_at from public.cohort_elections where id=$1", [election])).rows[0].vote_starts_at !== null, "manual start must record actual opening time");
check((await db.query("select nomination_deadline < 'infinity'::timestamptz as closed from public.cohort_elections where id=$1", [election])).rows[0].closed, "manual start must record actual nomination close time");
check((await db.query("select round from public.cohort_vote_rounds where election_id=$1", [election])).rows.length === 1, "manual start must create main round");
denied = false;
try { await db.query("select public.set_cohort_members($1,$2)", [election, [member, outsider]]); } catch { denied = true; }
check(denied, "roster must be locked after manual start");
await db.query("select public.submit_cohort_ballot($1,0,'anonymous-a',$2)", [election, books.filter((_, index) => index !== 5)]);
await db.query("select public.submit_cohort_ballot($1,0,'anonymous-b',$2)", [election, books.filter((_, index) => index !== 6)]);
await db.query("select public.close_cohort_round($1)", [election]);
let result = (await db.query("select status,base_winners,cutoff_candidates from public.cohort_elections where id=$1", [election])).rows[0];
check(result.status === "closed" && result.base_winners.length === 5 && result.cutoff_candidates.length === 2, "cutoff tie must create one runoff seat");
denied = false;
try { await db.query("select public.submit_cohort_ballot($1,0,'late',$2)", [election, books.slice(0, 6)]); } catch { denied = true; }
check(denied, "closed round must reject late ballot");
await db.query("select public.start_cohort_runoff($1)", [election]);
await db.query("select public.submit_cohort_ballot($1,1,'anonymous-a',$2)", [election, [result.cutoff_candidates[0]]]);
await db.query("select public.submit_cohort_ballot($1,1,'anonymous-b',$2)", [election, [result.cutoff_candidates[1]]]);
await db.query("select public.close_cohort_round($1)", [election]);
result = (await db.query("select status,cutoff_candidates from public.cohort_elections where id=$1", [election])).rows[0];
check(result.status === "closed" && result.cutoff_candidates.length === 2, "tied runoff must require another runoff");
await db.query("select public.start_cohort_runoff($1)", [election]);
await db.query("select public.submit_cohort_ballot($1,2,'anonymous-a',$2)", [election, [result.cutoff_candidates[0]]]);
await db.query("select public.close_cohort_round($1)", [election]);
result = (await db.query("select status,selected_ids from public.cohort_elections where id=$1", [election])).rows[0];
check(result.status === "final" && result.selected_ids.length === 6, "runoff must select exactly six books");
const dates = Array.from({ length: 6 }, (_, index) => new Date(Date.UTC(2027, 0, index + 1)).toISOString());
await db.query("select public.register_cohort_schedules($1,$2,$3,'지난 모임 장소')", [election, result.selected_ids, dates]);
check((await db.query("select id from public.schedules where cohort=6")).rows.length === 6, "six schedules must be registered");
denied = false;
try { await db.query("select public.register_cohort_schedules($1,$2,$3,'지난 모임 장소')", [election, result.selected_ids, dates]); } catch { denied = true; }
check(denied, "schedule registration must be idempotent");
denied = false;
try { await db.query("select public.reset_cohort_vote($1)", [election]); } catch { denied = true; }
check(denied, "reset must be blocked after schedules are registered");
check((await db.query("select id from public.schedules where cohort=6")).rows.length === 6 && await countRows("cohort_vote_ballots", election) > 0, "blocked reset must keep schedules and ballots");
console.log("PASS: 6기 RLS, 발제 제한, 책·메모 동반 이동, 익명 투표, 결선, 일정 일괄 등록, 초기화");
await db.close();
