-- Existing attached notes move beside their book. Free notes keep their positions.
with placed as (
  select n.id, c.x as book_x, c.y as book_y,
    row_number() over (partition by n.candidate_id order by n.created_at, n.id) - 1 as note_index
  from public.cohort_canvas_notes n
  join public.cohort_book_candidates c on c.id = n.candidate_id
)
update public.cohort_canvas_notes n
set x = p.book_x + 235, y = p.book_y + p.note_index * 90
from placed p where n.id = p.id;

create or replace function public.move_cohort_candidate_with_notes(
  p_election_id uuid, p_candidate_id uuid, p_x double precision, p_y double precision
) returns void language plpgsql security definer set search_path = '' as $$
declare v_candidate public.cohort_book_candidates%rowtype;
begin
  select * into v_candidate from public.cohort_book_candidates
    where id = p_candidate_id and election_id = p_election_id for update;
  if not found then raise exception 'candidate not found'; end if;
  update public.cohort_canvas_notes
    set x = x + (p_x - v_candidate.x), y = y + (p_y - v_candidate.y)
    where candidate_id = p_candidate_id and election_id = p_election_id;
  update public.cohort_book_candidates set x = p_x, y = p_y where id = p_candidate_id;
end $$;
revoke all on function public.move_cohort_candidate_with_notes(uuid,uuid,double precision,double precision) from public, anon, authenticated;
grant execute on function public.move_cohort_candidate_with_notes(uuid,uuid,double precision,double precision) to service_role;

-- The one-time genre grouping also has to carry attached notes with each book.
create or replace function public.group_cohort_candidates(p_election_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
declare v_position record;
begin
  select * into v_election from public.cohort_elections where id = p_election_id for update;
  if not found or v_election.grouped_at is not null or now() < v_election.nomination_deadline then return; end if;
  for v_position in
    select id, old_x, old_y,
      (array_position(array['인문','사회','예술','과학','문학'], representative_genre) - 1) * 380 as new_x,
      (row_number() over (partition by representative_genre order by title, id) - 1) * 240 as new_y
    from (
      select id, title, representative_genre, x as old_x, y as old_y
      from public.cohort_book_candidates where election_id = p_election_id
    ) candidate
  loop
    update public.cohort_canvas_notes
      set x = x + (v_position.new_x - v_position.old_x),
          y = y + (v_position.new_y - v_position.old_y)
      where candidate_id = v_position.id and election_id = p_election_id;
    update public.cohort_book_candidates
      set x = v_position.new_x, y = v_position.new_y where id = v_position.id;
  end loop;
  update public.cohort_elections set grouped_at = now() where id = p_election_id;
end $$;
revoke all on function public.group_cohort_candidates(uuid) from public, anon, authenticated;
grant execute on function public.group_cohort_candidates(uuid) to service_role;
