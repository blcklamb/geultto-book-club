create table public.cohort_elections (
  id uuid primary key default gen_random_uuid(),
  cohort integer not null unique,
  nomination_deadline timestamptz not null,
  vote_starts_at timestamptz not null,
  status text not null default 'setup' check (status in ('setup','voting','closed','runoff','final')),
  current_round integer not null default 0,
  reveal_step integer not null default 0,
  grouped_at timestamptz,
  base_winners uuid[] not null default '{}',
  runoff_winners uuid[] not null default '{}',
  cutoff_candidates uuid[] not null default '{}',
  selected_ids uuid[] not null default '{}',
  schedule_registered_at timestamptz,
  created_at timestamptz not null default now(),
  check (vote_starts_at > nomination_deadline)
);

create table public.cohort_election_members (
  election_id uuid not null references public.cohort_elections(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  primary key (election_id, user_id)
);

create table public.cohort_book_cart (
  election_id uuid not null references public.cohort_elections(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  book_key text not null,
  title text not null,
  author text not null,
  thumbnail_url text,
  book_url text,
  primary key (election_id, user_id, book_key)
);

create table public.cohort_book_candidates (
  id uuid primary key default gen_random_uuid(),
  election_id uuid not null references public.cohort_elections(id) on delete cascade,
  book_key text not null,
  title text not null,
  author text not null,
  thumbnail_url text,
  book_url text,
  representative_genre text not null check (representative_genre in ('인문','사회','예술','과학','문학')),
  x double precision not null default 0,
  y double precision not null default 0,
  unique (election_id, book_key)
);

create table public.cohort_book_nominations (
  candidate_id uuid not null references public.cohort_book_candidates(id) on delete cascade,
  election_id uuid not null references public.cohort_elections(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  genre text not null check (genre in ('인문','사회','예술','과학','문학')),
  reason text not null check (length(trim(reason)) > 0),
  primary key (candidate_id, user_id),
  unique (election_id, user_id, genre)
);

create or replace function public.check_cohort_nomination_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
begin
  perform pg_advisory_xact_lock(hashtext(new.election_id::text || new.user_id::text));
  select * into v_election from public.cohort_elections where id = new.election_id;
  if v_election.status <> 'setup' or now() >= v_election.nomination_deadline then
    raise exception 'nomination is closed';
  end if;
  if (select count(*) from public.cohort_book_nominations
      where election_id = new.election_id and user_id = new.user_id) >= 3 then
    raise exception 'nomination limit reached';
  end if;
  return new;
end $$;
create trigger check_cohort_nomination_limit before insert on public.cohort_book_nominations
  for each row execute function public.check_cohort_nomination_limit();

-- Creating a candidate and its nomination must commit together. A failed fourth
-- nomination must never leave an empty candidate on the voting board.
create or replace function public.nominate_cohort_book(
  p_election_id uuid, p_user_id uuid, p_book_key text,
  p_title text, p_author text, p_thumbnail_url text, p_book_url text,
  p_genre text, p_reason text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_candidate_id uuid;
declare v_genre_count integer;
begin
  if p_genre not in ('인문','사회','예술','과학','문학')
    or length(trim(p_title)) = 0 or length(trim(p_author)) = 0
    or length(trim(p_reason)) = 0 or length(p_reason) > 2000 then
    raise exception 'invalid nomination';
  end if;
  if not exists (select 1 from public.cohort_election_members
    where election_id = p_election_id and user_id = p_user_id) then
    raise exception 'not a cohort member';
  end if;
  select count(*) into v_genre_count from public.cohort_book_candidates
    where election_id = p_election_id and representative_genre = p_genre;
  insert into public.cohort_book_candidates(
    election_id,book_key,title,author,thumbnail_url,book_url,representative_genre,x,y
  ) values (
    p_election_id,p_book_key,p_title,p_author,p_thumbnail_url,p_book_url,p_genre,
    (array_position(array['인문','사회','예술','과학','문학'],p_genre)-1)*380,v_genre_count*240
  ) on conflict (election_id,book_key) do nothing returning id into v_candidate_id;
  if v_candidate_id is null then
    select id into v_candidate_id from public.cohort_book_candidates
      where election_id = p_election_id and book_key = p_book_key;
  end if;
  insert into public.cohort_book_nominations(candidate_id,election_id,user_id,genre,reason)
    values(v_candidate_id,p_election_id,p_user_id,p_genre,p_reason);
  return v_candidate_id;
end $$;
revoke all on function public.nominate_cohort_book(uuid,uuid,text,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.nominate_cohort_book(uuid,uuid,text,text,text,text,text,text,text) to service_role;

create table public.cohort_canvas_notes (
  id uuid primary key default gen_random_uuid(),
  election_id uuid not null references public.cohort_elections(id) on delete cascade,
  candidate_id uuid references public.cohort_book_candidates(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  body text not null check (length(trim(body)) > 0 and length(body) <= 1000),
  x double precision not null default 0,
  y double precision not null default 0,
  created_at timestamptz not null default now()
);

create table public.cohort_vote_rounds (
  election_id uuid not null references public.cohort_elections(id) on delete cascade,
  round integer not null,
  seats integer not null check (seats between 1 and 6),
  candidate_ids uuid[] not null default '{}',
  status text not null default 'open' check (status in ('open','closed')),
  primary key (election_id, round)
);

-- Intentionally no user ID, IP address, or per-ballot timestamps. The API derives
-- ballot_id with an app-only HMAC secret and never exposes this table to clients.
create table public.cohort_vote_ballots (
  election_id uuid not null,
  round integer not null,
  ballot_id text not null,
  candidate_ids uuid[] not null,
  primary key (election_id, round, ballot_id),
  foreign key (election_id, round) references public.cohort_vote_rounds(election_id, round) on delete cascade
);

create table public.cohort_schedule_links (
  election_id uuid not null references public.cohort_elections(id) on delete cascade,
  candidate_id uuid not null references public.cohort_book_candidates(id) on delete cascade,
  schedule_id uuid not null unique references public.schedules(id) on delete cascade,
  primary key (election_id, candidate_id)
);

alter table public.cohort_elections enable row level security;
alter table public.cohort_election_members enable row level security;
alter table public.cohort_book_cart enable row level security;
alter table public.cohort_book_candidates enable row level security;
alter table public.cohort_book_nominations enable row level security;
alter table public.cohort_canvas_notes enable row level security;
alter table public.cohort_vote_rounds enable row level security;
alter table public.cohort_vote_ballots enable row level security;
alter table public.cohort_schedule_links enable row level security;

-- All reads and writes go through role-checked server routes. In particular,
-- ballot rows must never be readable via the authenticated or anon APIs.
grant all on public.cohort_elections, public.cohort_election_members,
  public.cohort_book_cart, public.cohort_book_candidates,
  public.cohort_book_nominations, public.cohort_canvas_notes,
  public.cohort_vote_rounds, public.cohort_vote_ballots,
  public.cohort_schedule_links to service_role;

-- The shared board is readable only by designated members and site admins.
-- Ballots, member IDs, and participation records are never published.
grant select on public.cohort_election_members, public.cohort_book_candidates, public.cohort_book_nominations,
  public.cohort_canvas_notes to authenticated;
create policy "Sixth cohort self membership" on public.cohort_election_members
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Sixth cohort board candidates" on public.cohort_book_candidates
  for select to authenticated using (
    exists (select 1 from public.cohort_election_members m where m.election_id = cohort_book_candidates.election_id and m.user_id = (select auth.uid()))
    or exists (select 1 from public.users u where u.id = (select auth.uid()) and u.role = 'admin' and not u.is_deactivated)
  );
create policy "Sixth cohort board nominations" on public.cohort_book_nominations
  for select to authenticated using (
    exists (select 1 from public.cohort_election_members m where m.election_id = cohort_book_nominations.election_id and m.user_id = (select auth.uid()))
    or exists (select 1 from public.users u where u.id = (select auth.uid()) and u.role = 'admin' and not u.is_deactivated)
  );
create policy "Sixth cohort board notes" on public.cohort_canvas_notes
  for select to authenticated using (
    exists (select 1 from public.cohort_election_members m where m.election_id = cohort_canvas_notes.election_id and m.user_id = (select auth.uid()))
    or exists (select 1 from public.users u where u.id = (select auth.uid()) and u.role = 'admin' and not u.is_deactivated)
  );
do $$
declare tab text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach tab in array array['cohort_book_candidates','cohort_book_nominations','cohort_canvas_notes'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tab) then
      execute format('alter publication supabase_realtime add table public.%I', tab);
    end if;
  end loop;
end $$;

create or replace function public.group_cohort_candidates(p_election_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
begin
  select * into v_election from public.cohort_elections where id = p_election_id for update;
  if not found or v_election.grouped_at is not null or now() < v_election.nomination_deadline then return; end if;
  with positions as (
    select id,
      (array_position(array['인문','사회','예술','과학','문학'], representative_genre) - 1) * 380 as x,
      (row_number() over (partition by representative_genre order by title, id) - 1) * 240 as y
    from public.cohort_book_candidates where election_id = p_election_id
  )
  update public.cohort_book_candidates c set x = p.x, y = p.y
  from positions p where c.id = p.id;
  update public.cohort_elections set grouped_at = now() where id = p_election_id;
end $$;
revoke all on function public.group_cohort_candidates(uuid) from public, anon, authenticated;
grant execute on function public.group_cohort_candidates(uuid) to service_role;

create or replace function public.set_cohort_members(p_election_id uuid, p_user_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
begin
  select * into v_election from public.cohort_elections where id = p_election_id for update;
  if not found or v_election.status <> 'setup' or now() >= v_election.vote_starts_at then
    raise exception 'member list is locked';
  end if;
  if (select count(distinct item) from unnest(p_user_ids) item) <> coalesce(array_length(p_user_ids,1),0)
    or exists (select 1 from unnest(p_user_ids) item
       left join public.users u on u.id = item
       where u.id is null or u.role::text not in ('member','admin') or u.is_deactivated) then
    raise exception 'invalid members';
  end if;
  delete from public.cohort_election_members where election_id = p_election_id;
  insert into public.cohort_election_members(election_id,user_id)
    select p_election_id, item from unnest(p_user_ids) item;
end $$;
revoke all on function public.set_cohort_members(uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.set_cohort_members(uuid,uuid[]) to service_role;

create or replace function public.submit_cohort_ballot(
  p_election_id uuid, p_round integer, p_ballot_id text, p_candidate_ids uuid[]
) returns void language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
declare v_round public.cohort_vote_rounds%rowtype;
begin
  select * into v_election from public.cohort_elections where id = p_election_id for update;
  select * into v_round from public.cohort_vote_rounds where election_id = p_election_id and round = p_round;
  if not found or v_election.current_round <> p_round or v_round.status <> 'open'
    or (p_round = 0 and v_election.status <> 'voting')
    or (p_round > 0 and v_election.status <> 'runoff')
    or coalesce(array_length(p_candidate_ids,1),0) <> v_round.seats
    or (select count(distinct item) from unnest(p_candidate_ids) item) <> v_round.seats
    or not p_candidate_ids <@ v_round.candidate_ids then
    raise exception 'invalid or closed ballot';
  end if;
  insert into public.cohort_vote_ballots(election_id,round,ballot_id,candidate_ids)
    values(p_election_id,p_round,p_ballot_id,p_candidate_ids)
    on conflict(election_id,round,ballot_id) do update set candidate_ids = excluded.candidate_ids;
end $$;
revoke all on function public.submit_cohort_ballot(uuid,integer,text,uuid[]) from public, anon, authenticated;
grant execute on function public.submit_cohort_ballot(uuid,integer,text,uuid[]) to service_role;

create or replace function public.close_cohort_round(p_election_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
declare v_round public.cohort_vote_rounds%rowtype;
declare v_ids uuid[];
declare v_votes bigint[];
declare v_winners uuid[] := '{}';
declare v_tied uuid[] := '{}';
declare v_threshold bigint;
declare v_i integer;
declare v_runoff_winners uuid[];
begin
  select * into v_election from public.cohort_elections where id = p_election_id for update;
  if not found or (v_election.current_round = 0 and v_election.status <> 'voting')
    or (v_election.current_round > 0 and v_election.status <> 'runoff') then
    raise exception 'round is not open';
  end if;
  select * into v_round from public.cohort_vote_rounds
    where election_id = p_election_id and round = v_election.current_round for update;
  if not found or v_round.status <> 'open' then raise exception 'round is not open'; end if;
  select array_agg(id order by votes desc, id), array_agg(votes order by votes desc, id)
    into v_ids, v_votes
  from (
    select candidate.id,
      (select count(*) from public.cohort_vote_ballots ballot
       where ballot.election_id = p_election_id and ballot.round = v_round.round
         and candidate.id = any(ballot.candidate_ids)) as votes
    from unnest(v_round.candidate_ids) as candidate(id)
  ) counted;
  if coalesce(array_length(v_ids,1),0) < v_round.seats then raise exception 'not enough candidates'; end if;
  v_threshold := v_votes[v_round.seats];
  for v_i in 1..array_length(v_ids,1) loop
    if v_votes[v_i] > v_threshold then v_winners := array_append(v_winners,v_ids[v_i]);
    elsif v_votes[v_i] = v_threshold then v_tied := array_append(v_tied,v_ids[v_i]); end if;
  end loop;
  if coalesce(array_length(v_winners,1),0) + coalesce(array_length(v_tied,1),0) <= v_round.seats then
    v_winners := v_winners || v_tied;
    v_tied := '{}';
  end if;
  update public.cohort_vote_rounds set status = 'closed'
    where election_id = p_election_id and round = v_round.round;
  if v_round.round = 0 then
    update public.cohort_elections set
      status = case when coalesce(array_length(v_tied,1),0) > 0 then 'closed' else 'final' end,
      base_winners = v_winners, cutoff_candidates = v_tied,
      selected_ids = case when coalesce(array_length(v_tied,1),0) > 0 then '{}'::uuid[] else v_winners end,
      reveal_step = 0
      where id = p_election_id;
  else
    v_runoff_winners := v_election.runoff_winners || v_winners;
    update public.cohort_elections set
      status = case when coalesce(array_length(v_tied,1),0) > 0 then 'closed' else 'final' end,
      runoff_winners = v_runoff_winners, cutoff_candidates = v_tied,
      selected_ids = case when coalesce(array_length(v_tied,1),0) > 0 then '{}'::uuid[] else v_election.base_winners || v_runoff_winners end,
      reveal_step = 0
      where id = p_election_id;
  end if;
end $$;
revoke all on function public.close_cohort_round(uuid) from public, anon, authenticated;
grant execute on function public.close_cohort_round(uuid) to service_role;

create or replace function public.start_cohort_runoff(p_election_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
declare v_seats integer;
begin
  select * into v_election from public.cohort_elections where id = p_election_id for update;
  if not found or v_election.status <> 'closed' then raise exception 'runoff is unavailable'; end if;
  v_seats := 6 - coalesce(array_length(v_election.base_winners,1),0)
    - coalesce(array_length(v_election.runoff_winners,1),0);
  if v_seats < 1 or coalesce(array_length(v_election.cutoff_candidates,1),0) <= v_seats then
    raise exception 'invalid runoff candidates';
  end if;
  insert into public.cohort_vote_rounds(election_id,round,seats,candidate_ids,status)
    values(p_election_id,v_election.current_round+1,v_seats,v_election.cutoff_candidates,'open');
  update public.cohort_elections set status='runoff',current_round=v_election.current_round+1
    where id=p_election_id;
end $$;
revoke all on function public.start_cohort_runoff(uuid) from public, anon, authenticated;
grant execute on function public.start_cohort_runoff(uuid) to service_role;

create or replace function public.register_cohort_schedules(
  p_election_id uuid, p_candidate_ids uuid[], p_dates timestamptz[], p_place text
) returns void language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
declare v_candidate public.cohort_book_candidates%rowtype;
declare v_schedule_id uuid;
declare i integer;
begin
  select * into v_election from public.cohort_elections where id = p_election_id for update;
  if not found or v_election.status <> 'final' or v_election.schedule_registered_at is not null
    or coalesce(array_length(p_candidate_ids,1),0) <> 6
    or coalesce(array_length(p_dates,1),0) <> 6 or trim(p_place) = ''
    or (select count(distinct item) from unnest(p_candidate_ids) item) <> 6
    or not (p_candidate_ids @> v_election.selected_ids and v_election.selected_ids @> p_candidate_ids) then
    raise exception 'invalid schedule registration';
  end if;
  for i in 1..6 loop
    select * into v_candidate from public.cohort_book_candidates
      where id = p_candidate_ids[i] and election_id = p_election_id;
    if not found or p_dates[i] is null then raise exception 'invalid candidate or date'; end if;
    insert into public.schedules(date,place,book_title,book_link,genre_tag,cohort)
      values(p_dates[i],p_place,v_candidate.title,v_candidate.book_url,v_candidate.representative_genre,v_election.cohort)
      returning id into v_schedule_id;
    insert into public.cohort_schedule_links(election_id,candidate_id,schedule_id)
      values(p_election_id,v_candidate.id,v_schedule_id);
  end loop;
  update public.cohort_elections set schedule_registered_at = now() where id = p_election_id;
end $$;
revoke all on function public.register_cohort_schedules(uuid,uuid[],timestamptz[],text) from public, anon, authenticated;
grant execute on function public.register_cohort_schedules(uuid,uuid[],timestamptz[],text) to service_role;
