-- The administrator opens voting after nominations close. The old scheduled
-- start column now records the actual opening time instead of a future plan.
alter table public.cohort_elections drop constraint if exists cohort_elections_check;
alter table public.cohort_elections alter column vote_starts_at drop not null;
update public.cohort_elections set vote_starts_at = null where status = 'setup';

create or replace function public.set_cohort_members(p_election_id uuid, p_user_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
begin
  select * into v_election from public.cohort_elections where id = p_election_id for update;
  if not found or v_election.status <> 'setup' then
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

create or replace function public.start_cohort_vote(p_election_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
declare v_candidate_ids uuid[];
declare v_member_count integer;
begin
  select * into v_election from public.cohort_elections where id = p_election_id for update;
  if not found or v_election.status <> 'setup' or now() < v_election.nomination_deadline then
    raise exception 'nominations are still open';
  end if;
  select array_agg(id order by id) into v_candidate_ids
    from public.cohort_book_candidates where election_id = p_election_id;
  select count(*) into v_member_count from public.cohort_election_members
    where election_id = p_election_id;
  if coalesce(array_length(v_candidate_ids,1),0) < 6 or v_member_count = 0 then
    raise exception 'at least six books and one member are required';
  end if;
  perform public.group_cohort_candidates(p_election_id);
  insert into public.cohort_vote_rounds(election_id,round,seats,candidate_ids,status)
    values(p_election_id,0,6,v_candidate_ids,'open');
  update public.cohort_elections set status='voting', vote_starts_at=now()
    where id=p_election_id;
end $$;
revoke all on function public.start_cohort_vote(uuid) from public, anon, authenticated;
grant execute on function public.start_cohort_vote(uuid) to service_role;
