-- A book remains while any member nominates it. When the final nomination is
-- removed, delete its attached notes together with the candidate.
create or replace function public.update_cohort_nomination(
  p_election_id uuid, p_user_id uuid, p_candidate_id uuid,
  p_book_key text, p_title text, p_author text,
  p_thumbnail_url text, p_book_url text, p_genre text, p_reason text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
declare v_old public.cohort_book_candidates%rowtype;
declare v_target_id uuid;
declare v_count integer;
begin
  select * into v_election from public.cohort_elections where id = p_election_id for update;
  if not found or v_election.status <> 'setup' or now() >= v_election.nomination_deadline then
    raise exception 'nomination is closed';
  end if;
  if p_genre is null or p_genre not in ('인문','사회','예술','과학','문학')
    or length(trim(coalesce(p_book_key,''))) = 0
    or length(trim(coalesce(p_title,''))) = 0 or length(p_title) > 300
    or length(trim(coalesce(p_author,''))) = 0 or length(p_author) > 200
    or length(trim(coalesce(p_reason,''))) = 0 or length(p_reason) > 2000 then
    raise exception 'invalid nomination';
  end if;
  select * into v_old from public.cohort_book_candidates
    where id = p_candidate_id and election_id = p_election_id for update;
  if not found or not exists (
    select 1 from public.cohort_book_nominations
    where candidate_id = p_candidate_id and election_id = p_election_id and user_id = p_user_id
  ) then raise exception 'nomination not found'; end if;

  if v_old.book_key = p_book_key then
    update public.cohort_book_nominations set genre = p_genre, reason = p_reason
      where candidate_id = p_candidate_id and user_id = p_user_id;
    select count(*) into v_count from public.cohort_book_nominations where candidate_id = p_candidate_id;
    if v_count = 1 then
      update public.cohort_book_candidates set
        title = p_title, author = p_author,
        thumbnail_url = coalesce(p_thumbnail_url, thumbnail_url),
        book_url = coalesce(p_book_url, book_url),
        representative_genre = p_genre
      where id = p_candidate_id;
    end if;
    return p_candidate_id;
  end if;

  insert into public.cohort_book_candidates(
    election_id,book_key,title,author,thumbnail_url,book_url,representative_genre,x,y
  ) values (
    p_election_id,p_book_key,p_title,p_author,p_thumbnail_url,p_book_url,p_genre,
    (array_position(array['인문','사회','예술','과학','문학'],p_genre)-1)*380,
    (select count(*) from public.cohort_book_candidates where election_id = p_election_id and representative_genre = p_genre)*240
  ) on conflict (election_id,book_key) do nothing returning id into v_target_id;
  if v_target_id is null then
    select id into v_target_id from public.cohort_book_candidates
      where election_id = p_election_id and book_key = p_book_key;
  end if;
  delete from public.cohort_book_nominations
    where candidate_id = p_candidate_id and user_id = p_user_id;
  insert into public.cohort_book_nominations(candidate_id,election_id,user_id,genre,reason)
    values(v_target_id,p_election_id,p_user_id,p_genre,p_reason);
  if not exists (select 1 from public.cohort_book_nominations where candidate_id = p_candidate_id) then
    delete from public.cohort_canvas_notes where candidate_id = p_candidate_id;
    delete from public.cohort_book_candidates where id = p_candidate_id;
  end if;
  return v_target_id;
end $$;
revoke all on function public.update_cohort_nomination(uuid,uuid,uuid,text,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.update_cohort_nomination(uuid,uuid,uuid,text,text,text,text,text,text,text) to service_role;

create or replace function public.delete_cohort_nomination(
  p_election_id uuid, p_user_id uuid, p_candidate_id uuid
) returns void language plpgsql security definer set search_path = '' as $$
declare v_election public.cohort_elections%rowtype;
begin
  select * into v_election from public.cohort_elections where id = p_election_id for update;
  if not found or v_election.status <> 'setup' or now() >= v_election.nomination_deadline then
    raise exception 'nomination is closed';
  end if;
  delete from public.cohort_book_nominations
    where election_id = p_election_id and user_id = p_user_id and candidate_id = p_candidate_id;
  if not found then raise exception 'nomination not found'; end if;
  if not exists (select 1 from public.cohort_book_nominations where candidate_id = p_candidate_id) then
    delete from public.cohort_canvas_notes where candidate_id = p_candidate_id;
    delete from public.cohort_book_candidates where id = p_candidate_id and election_id = p_election_id;
  end if;
end $$;
revoke all on function public.delete_cohort_nomination(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.delete_cohort_nomination(uuid,uuid,uuid) to service_role;
