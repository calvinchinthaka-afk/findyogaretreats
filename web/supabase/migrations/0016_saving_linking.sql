-- 1. Saving: teachers and Journal guides as well as retreats, and a saved list people can share by link.
create table if not exists public.saved_teachers (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  teacher_id  uuid not null references public.teachers(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, teacher_id)
);
create table if not exists public.saved_articles (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  article_id  uuid not null references public.articles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, article_id)
);
-- One link per person. The token is long and random. Turning the link off deletes the row.
create table if not exists public.shared_lists (
  token       text primary key check (length(token) >= 20),
  user_id     uuid not null unique references public.profiles(id) on delete cascade,
  name        text not null check (length(name) between 1 and 60),
  created_at  timestamptz not null default now()
);

-- The app reads and writes these on the server. Signed-in people can read their own rows; nobody else can.
alter table public.saved_teachers enable row level security;
alter table public.saved_articles enable row level security;
alter table public.shared_lists enable row level security;
revoke all on public.saved_teachers, public.saved_articles, public.shared_lists from anon, authenticated;
grant select on public.saved_teachers, public.saved_articles, public.shared_lists to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.saved_teachers, public.saved_articles, public.shared_lists to service_role;
  end if;
end $$;
drop policy if exists saved_teachers_self on public.saved_teachers;
create policy saved_teachers_self on public.saved_teachers for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists saved_articles_self on public.saved_articles;
create policy saved_articles_self on public.saved_articles for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists shared_lists_self on public.shared_lists;
create policy shared_lists_self on public.shared_lists for select to authenticated using (user_id = (select auth.uid()));

-- 2. Teachers and retreats. A host links their own teachers straight away; anyone else's teacher has to accept first.
alter table public.retreat_teachers add column if not exists status text not null default 'accepted';
alter table public.retreat_teachers drop constraint if exists retreat_teachers_status_check;
alter table public.retreat_teachers add constraint retreat_teachers_status_check check (status in ('invited', 'accepted'));
create index if not exists retreat_teachers_teacher_idx on public.retreat_teachers (teacher_id);
drop policy if exists retreat_teachers_public on public.retreat_teachers;
create policy retreat_teachers_public on public.retreat_teachers for select using (status = 'accepted');

-- 3. Social pages (official Instagram, YouTube, Facebook, TikTok and Pinterest addresses only) and what a teacher offers.
alter table public.teachers add column if not exists social jsonb not null default '{}';
alter table public.teachers add column if not exists programmes jsonb not null default '[]';
alter table public.hosts add column if not exists social jsonb not null default '{}';

-- 4. Community: when someone last looked at the answers to their own questions.
alter table public.profiles add column if not exists answers_seen_at timestamptz not null default now();
create index if not exists community_posts_author_idx on public.community_posts (author_id);
create index if not exists community_posts_retreat_idx on public.community_posts (retreat_id);
create index if not exists community_answers_post_idx on public.community_answers (post_id);
