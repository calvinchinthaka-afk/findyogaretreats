-- Find a teacher: where they teach, what they specialise in, and who is featured.
alter table public.teachers
  add column if not exists location text,
  add column if not exists country text,
  add column if not exists expertise text[] not null default '{}',
  add column if not exists tagline text,
  add column if not exists featured boolean not null default false,
  add column if not exists is_sample boolean not null default false;
create index if not exists teachers_featured_idx on public.teachers (featured desc, years_teaching desc nulls last);
