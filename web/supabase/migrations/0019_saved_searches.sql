-- Searches a guest has asked us to watch. Once a day we look for retreats that weren't there before and email them.
create table if not exists public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  query jsonb not null check (jsonb_typeof(query) = 'object' and length(query::text) <= 1000),
  -- Retreats they already knew about, so each one is only ever sent once.
  seen uuid[] not null default '{}',
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, query)
);
create index if not exists saved_searches_due on public.saved_searches (checked_at);
-- Only the website's own server reads and writes this.
alter table public.saved_searches enable row level security;
revoke all on public.saved_searches from anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant select, insert, update, delete on public.saved_searches to service_role; end if;
end $$;
