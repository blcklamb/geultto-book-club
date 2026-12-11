-- Give each nominator a persistent, randomly chosen pastel color per election.
-- Keep the assignment even if their last nomination is temporarily removed.
create table public.cohort_nominator_colors (
  election_id uuid not null references public.cohort_elections(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  primary key (election_id, user_id),
  unique (election_id, color)
);
alter table public.cohort_nominator_colors enable row level security;
revoke all on public.cohort_nominator_colors from public, anon, authenticated;
grant select, insert, update, delete on public.cohort_nominator_colors to service_role;

create or replace function public.ensure_cohort_nominator_color(p_election_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_color text;
declare v_attempt integer;
begin
  if exists (select 1 from public.cohort_nominator_colors
    where election_id = p_election_id and user_id = p_user_id) then return; end if;
  for v_attempt in 1..20 loop
    select palette.color into v_color
      from unnest(array[
        '#fce9e2', '#e7efff', '#e4f2e8', '#fff0d8',
        '#f0e8fa', '#dff3f3', '#fce8f0', '#edf0d9',
        '#e9e8f7', '#f8eadc', '#dfeefa', '#e7f1df'
      ]) as palette(color)
      where not exists (
        select 1 from public.cohort_nominator_colors assigned
        where assigned.election_id = p_election_id and assigned.color = palette.color
      )
      order by random() limit 1;
    if v_color is null then
      v_color := '#' ||
        lpad(to_hex((200 + floor(random() * 46))::integer), 2, '0') ||
        lpad(to_hex((200 + floor(random() * 46))::integer), 2, '0') ||
        lpad(to_hex((200 + floor(random() * 46))::integer), 2, '0');
    end if;
    begin
      insert into public.cohort_nominator_colors(election_id, user_id, color)
        values (p_election_id, p_user_id, v_color)
        on conflict (election_id, user_id) do nothing;
      return;
    exception when unique_violation then
      -- Another nominator already has this color. Draw another one.
    end;
  end loop;
  raise exception 'could not assign a distinct nominator color';
end $$;
revoke all on function public.ensure_cohort_nominator_color(uuid,uuid) from public, anon, authenticated;
grant execute on function public.ensure_cohort_nominator_color(uuid,uuid) to service_role;

create or replace function public.assign_cohort_nominator_color()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.ensure_cohort_nominator_color(new.election_id, new.user_id);
  return new;
end $$;
create trigger assign_cohort_nominator_color after insert on public.cohort_book_nominations
  for each row execute function public.assign_cohort_nominator_color();

do $$
declare v_nominator record;
begin
  for v_nominator in
    select distinct election_id, user_id from public.cohort_book_nominations
  loop
    perform public.ensure_cohort_nominator_color(v_nominator.election_id, v_nominator.user_id);
  end loop;
end $$;
