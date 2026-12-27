create table public.reading_log_books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  author text,
  genre text,
  finished_on date not null,
  rating smallint check (rating between 1 and 5),
  one_line_review text check (char_length(one_line_review) <= 200),
  isbn text,
  publisher text,
  thumbnail_url text,
  book_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reading_log_books_user_finished_idx on public.reading_log_books(user_id, finished_on);

create table public.year_in_review_recommendations (
  user_id uuid not null references public.users(id) on delete cascade,
  year integer not null check (year between 2000 and 2100),
  recommendations jsonb not null,
  source_hash text not null,
  model text not null,
  generation_count integer not null default 1 check (generation_count >= 1),
  generated_at timestamptz not null default now(),
  primary key (user_id, year)
);

-- Service role only. A claim serializes generation for one member and year.
create table public.year_in_review_generation_claims (
  user_id uuid not null references public.users(id) on delete cascade,
  year integer not null check (year between 2000 and 2100),
  token uuid not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, year)
);

alter table public.reading_log_books enable row level security;
alter table public.year_in_review_recommendations enable row level security;
alter table public.year_in_review_generation_claims enable row level security;

create function public.year_review_is_approved_member(member_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.users where id = member_id
    and role in ('member', 'admin') and not is_deactivated);
$$;
revoke all on function public.year_review_is_approved_member(uuid) from public;
grant execute on function public.year_review_is_approved_member(uuid) to authenticated;

create policy "Approved members read reading logs" on public.reading_log_books
  for select to authenticated using (
    public.year_review_is_approved_member((select auth.uid()))
    and public.year_review_is_approved_member(user_id)
  );
create policy "Approved members add own reading logs" on public.reading_log_books
  for insert to authenticated with check (
    user_id = (select auth.uid()) and public.year_review_is_approved_member((select auth.uid()))
  );
create policy "Approved members edit own reading logs" on public.reading_log_books
  for update to authenticated using (user_id = (select auth.uid()) and public.year_review_is_approved_member((select auth.uid())))
  with check (user_id = (select auth.uid()) and public.year_review_is_approved_member((select auth.uid())));
create policy "Approved members delete own reading logs" on public.reading_log_books
  for delete to authenticated using (user_id = (select auth.uid()) and public.year_review_is_approved_member((select auth.uid())));
create policy "Approved members read recommendations" on public.year_in_review_recommendations
  for select to authenticated using (
    public.year_review_is_approved_member((select auth.uid()))
    and public.year_review_is_approved_member(user_id)
  );

grant select, insert, update, delete on public.reading_log_books to authenticated;
grant select on public.year_in_review_recommendations to authenticated;
