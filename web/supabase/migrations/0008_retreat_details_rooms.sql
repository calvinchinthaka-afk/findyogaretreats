-- The full retreat page: programme, food, team, location, travel, FAQs (moderated with the listing),
-- and proper room types with beds and how many people each room sleeps.
alter table public.retreats add column if not exists details jsonb not null default '{}';
alter table public.retreat_room_options
  add column if not exists kind text not null default 'shared' check (kind in ('shared','private','dorm','villa','tent')),
  add column if not exists bed text check (bed in ('double','queen','king','twin','single','triple','bunks','mixed')),
  add column if not exists sleeps int not null default 1 check (sleeps between 1 and 20),
  add column if not exists size_m2 int,
  add column if not exists features text[] not null default '{}',
  add column if not exists photos text[] not null default '{}';
