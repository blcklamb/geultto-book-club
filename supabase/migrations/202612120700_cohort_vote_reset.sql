-- Remove an election with everything attached to it (members, cart, candidates,
-- nominations, colors, notes, rounds and ballots) through its cascading keys.
-- Once schedules exist, members may have written reviews on them, so refuse.
create or replace function public.reset_cohort_vote(p_election_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
begin
  select * into v_election from public.cohort_elections where id = p_election_id for update;
  if not found then raise exception 'election not found'; end if;
  if v_election.schedule_registered_at is not null then
    raise exception 'schedules are already registered';
  end if;
  delete from public.cohort_elections where id = p_election_id;
end $$;
revoke all on function public.reset_cohort_vote(uuid) from public, anon, authenticated;
grant execute on function public.reset_cohort_vote(uuid) to service_role;
