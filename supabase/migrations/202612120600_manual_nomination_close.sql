-- A setup election stays open for nominations until the administrator starts voting.
-- Infinity is an internal sentinel; the actual close time is stored at start.
alter table public.cohort_elections
  alter column nomination_deadline set default 'infinity'::timestamptz;
update public.cohort_elections
  set nomination_deadline = 'infinity'::timestamptz, grouped_at = null
  where status = 'setup';

-- Serialize new nominations with the administrator's start action.
create or replace function public.check_cohort_nomination_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
begin
  perform pg_advisory_xact_lock(hashtext(new.election_id::text || new.user_id::text));
  select * into v_election from public.cohort_elections
    where id = new.election_id for update;
  if not found or v_election.status <> 'setup' then
    raise exception 'nomination is closed';
  end if;
  if (select count(*) from public.cohort_book_nominations
      where election_id = new.election_id and user_id = new.user_id) >= 3 then
    raise exception 'nomination limit reached';
  end if;
  return new;
end $$;

create or replace function public.start_cohort_vote(p_election_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
declare v_candidate_ids uuid[];
declare v_member_count integer;
begin
  select * into v_election from public.cohort_elections where id = p_election_id for update;
  if not found or v_election.status <> 'setup' then
    raise exception 'voting has already started';
  end if;
  select array_agg(id order by id) into v_candidate_ids
    from public.cohort_book_candidates where election_id = p_election_id;
  select count(*) into v_member_count from public.cohort_election_members
    where election_id = p_election_id;
  if coalesce(array_length(v_candidate_ids,1),0) < 6 or v_member_count = 0 then
    raise exception 'at least six books and one member are required';
  end if;
  update public.cohort_elections set nomination_deadline = now()
    where id = p_election_id;
  perform public.group_cohort_candidates(p_election_id);
  insert into public.cohort_vote_rounds(election_id,round,seats,candidate_ids,status)
    values(p_election_id,0,6,v_candidate_ids,'open');
  update public.cohort_elections set status='voting', vote_starts_at=now()
    where id = p_election_id;
end $$;
revoke all on function public.start_cohort_vote(uuid) from public, anon, authenticated;
grant execute on function public.start_cohort_vote(uuid) to service_role;
