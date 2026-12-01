-- FindYogaRetreats database. Run once in Supabase: SQL Editor → paste → Run.
-- Money is stored in the smallest unit (pence for GBP) as integers.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  full_name   text,
  phone       text,
  role        text not null default 'guest' check (role in ('guest','host','moderator','admin')),
  created_at  timestamptz not null default now()
);

-- Every new sign-up gets a profile row.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

create table public.hosts (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null unique references public.profiles(id) on delete cascade,
  name               text not null,
  slug               text not null unique,
  bio                text,
  location           text,
  website            text,
  country            text not null default 'GB',          -- for Stripe payouts
  status             text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  review_note        text,
  reviewed_by        uuid references public.profiles(id),
  reviewed_at        timestamptz,
  stripe_account_id  text unique,
  payouts_enabled    boolean not null default false,
  commission_rate    numeric(5,4),                        -- null = platform default
  created_at         timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Retreats
-- ---------------------------------------------------------------------------
create table public.retreats (
  id                   uuid primary key default gen_random_uuid(),
  host_id              uuid not null references public.hosts(id) on delete cascade,
  slug                 text not null unique,
  title                text not null,
  summary              text,
  description          text,
  country              text,
  location             text,
  styles               text[] not null default '{}',
  level                text not null default 'all' check (level in ('all','beginner','intermediate','advanced')),
  days                 int not null default 7 check (days between 1 and 60),
  images               text[] not null default '{}',     -- public image URLs
  includes             text[] not null default '{}',
  currency             text not null default 'gbp',
  cancellation_policy  text not null default 'flexible' check (cancellation_policy in ('free','flexible','moderate')),
  free_cancel_days     int not null default 30 check (free_cancel_days between 0 and 120),
  deposit_percent      int not null default 20 check (deposit_percent between 10 and 100),
  balance_due_days     int not null default 30 check (balance_due_days between 0 and 120),
  booking_mode         text not null default 'instant' check (booking_mode in ('instant','request')),
  status               text not null default 'draft'
                         check (status in ('draft','pending','approved','changes_requested','rejected','archived')),
  moderation_note      text,
  submitted_at         timestamptz,
  published_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index on public.retreats (status);
create index on public.retreats (host_id);

create table public.retreat_rooms (
  id          uuid primary key default gen_random_uuid(),
  retreat_id  uuid not null references public.retreats(id) on delete cascade,
  name        text not null,
  description text,
  price       int not null check (price > 0),             -- per person, pence
  sort        int not null default 0
);

create table public.retreat_dates (
  id          uuid primary key default gen_random_uuid(),
  retreat_id  uuid not null references public.retreats(id) on delete cascade,
  start_date  date not null,
  end_date    date not null,
  spaces      int not null check (spaces >= 0),
  check (end_date >= start_date)
);
create index on public.retreat_dates (retreat_id, start_date);

-- ---------------------------------------------------------------------------
-- Bookings and money held in escrow
-- ---------------------------------------------------------------------------
create table public.bookings (
  id                   uuid primary key default gen_random_uuid(),
  ref                  text not null unique,
  retreat_id           uuid not null references public.retreats(id),
  date_id              uuid not null references public.retreat_dates(id),
  room_id              uuid not null references public.retreat_rooms(id),
  host_id              uuid not null references public.hosts(id),
  guest_id             uuid not null references public.profiles(id),
  guests               int not null check (guests between 1 and 12),
  first_name           text not null,
  last_name            text not null,
  email                text not null,
  phone                text,
  experience           text,
  diet                 text,
  note                 text,
  currency             text not null,
  unit_price           int not null,
  total                int not null,
  deposit              int not null,       -- what is charged at checkout (may equal total)
  balance              int not null,       -- total - deposit
  balance_due_date     date,
  amount_paid          int not null default 0,
  amount_refunded      int not null default 0,
  commission_rate      numeric(5,4) not null,
  -- snapshot of the terms the guest agreed to
  cancellation_policy  text not null,
  free_cancel_days     int not null,
  status               text not null default 'pending_payment' check (status in
                         ('pending_payment','requested','confirmed','declined','cancelled','completed','expired')),
  on_hold              boolean not null default false,   -- moderators: stop the escrow release
  hold_reason          text,
  cancelled_by         text check (cancelled_by in ('guest','host','moderator','system')),
  cancelled_at         timestamptz,
  balance_reminded_at  timestamptz,
  created_at           timestamptz not null default now()
);
create index on public.bookings (guest_id);
create index on public.bookings (host_id);
create index on public.bookings (status);

create table public.payments (
  id                    uuid primary key default gen_random_uuid(),
  booking_id            uuid not null references public.bookings(id) on delete cascade,
  kind                  text not null check (kind in ('deposit','balance','full')),
  amount                int not null,
  currency              text not null,
  status                text not null default 'pending' check (status in
                          ('pending','authorized','paid','failed','cancelled','refunded','partially_refunded')),
  stripe_session_id     text unique,
  stripe_payment_intent text,
  stripe_charge_id      text,
  amount_refunded       int not null default 0,
  commission            int,                -- set at release
  host_amount           int,                -- set at release
  stripe_transfer_id    text,
  released_at           timestamptz,
  created_at            timestamptz not null default now()
);
create index on public.payments (booking_id);

-- Places still free on a date (requests and unpaid checkouts younger than 1 hour hold a place).
create function public.spaces_left(p_date uuid) returns int
language sql stable as $$
  select d.spaces - coalesce((
    select sum(b.guests) from public.bookings b
    where b.date_id = d.id
      and (b.status in ('confirmed','requested','completed')
           or (b.status = 'pending_payment' and b.created_at > now() - interval '1 hour'))
  ), 0)::int
  from public.retreat_dates d where d.id = p_date
$$;

-- ---------------------------------------------------------------------------
-- Messages, enquiries, contact form, moderation log
-- ---------------------------------------------------------------------------
create table public.threads (
  id               uuid primary key default gen_random_uuid(),
  retreat_id       uuid references public.retreats(id) on delete set null,
  host_id          uuid not null references public.hosts(id) on delete cascade,
  guest_id         uuid not null references public.profiles(id) on delete cascade,
  booking_id       uuid references public.bookings(id) on delete set null,
  subject          text not null,
  last_message_at  timestamptz not null default now(),
  created_at       timestamptz not null default now()
);
create index on public.threads (guest_id);
create index on public.threads (host_id);

create table public.messages (
  id          uuid primary key default gen_random_uuid(),
  thread_id   uuid not null references public.threads(id) on delete cascade,
  sender_id   uuid not null references public.profiles(id) on delete cascade,
  body        text not null check (length(body) between 1 and 5000),
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index on public.messages (thread_id, created_at);

create table public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles(id) on delete set null,
  name        text not null,
  email       text not null,
  topic       text not null,
  message     text not null,
  status      text not null default 'new' check (status in ('new','handled')),
  created_at  timestamptz not null default now()
);

create table public.moderation_log (
  id            uuid primary key default gen_random_uuid(),
  entity        text not null check (entity in ('retreat','host','booking')),
  entity_id     uuid not null,
  moderator_id  uuid references public.profiles(id),
  action        text not null,
  note          text,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row level security. The website's server code uses the service key for
-- writes after checking who is signed in; these policies cover direct reads
-- with the public (anon) key, so nothing private leaks.
-- ---------------------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.hosts            enable row level security;
alter table public.retreats         enable row level security;
alter table public.retreat_rooms    enable row level security;
alter table public.retreat_dates    enable row level security;
alter table public.bookings         enable row level security;
alter table public.payments         enable row level security;
alter table public.threads          enable row level security;
alter table public.messages         enable row level security;
alter table public.contact_messages enable row level security;
alter table public.moderation_log   enable row level security;

create policy "own profile" on public.profiles for select using (auth.uid() = id);
create policy "approved hosts are public" on public.hosts for select using (status = 'approved' or user_id = auth.uid());
create policy "approved retreats are public" on public.retreats for select using (status = 'approved');
create policy "rooms of approved retreats" on public.retreat_rooms for select
  using (exists (select 1 from public.retreats r where r.id = retreat_id and r.status = 'approved'));
create policy "dates of approved retreats" on public.retreat_dates for select
  using (exists (select 1 from public.retreats r where r.id = retreat_id and r.status = 'approved'));
create policy "guest sees own bookings" on public.bookings for select using (guest_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Photo storage: public bucket, files go in a folder named after the host's user id.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('retreat-photos', 'retreat-photos', true)
on conflict (id) do nothing;

create policy "hosts upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'retreat-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "hosts delete own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'retreat-photos' and (storage.foldername(name))[1] = auth.uid()::text);
