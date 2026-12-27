-- Deactivation and demotion only change public.users, so cohort membership alone
-- must not keep the board readable through the authenticated Supabase API.
alter policy "Sixth cohort board candidates" on public.cohort_book_candidates
  using (exists (
    select 1 from public.users u
    where u.id = (select auth.uid()) and not u.is_deactivated and (
      u.role = 'admin' or (u.role = 'member' and exists (
        select 1 from public.cohort_election_members m
        where m.election_id = cohort_book_candidates.election_id and m.user_id = u.id
      ))
    )
  ));
alter policy "Sixth cohort board nominations" on public.cohort_book_nominations
  using (exists (
    select 1 from public.users u
    where u.id = (select auth.uid()) and not u.is_deactivated and (
      u.role = 'admin' or (u.role = 'member' and exists (
        select 1 from public.cohort_election_members m
        where m.election_id = cohort_book_nominations.election_id and m.user_id = u.id
      ))
    )
  ));
alter policy "Sixth cohort board notes" on public.cohort_canvas_notes
  using (exists (
    select 1 from public.users u
    where u.id = (select auth.uid()) and not u.is_deactivated and (
      u.role = 'admin' or (u.role = 'member' and exists (
        select 1 from public.cohort_election_members m
        where m.election_id = cohort_canvas_notes.election_id and m.user_id = u.id
      ))
    )
  ));
