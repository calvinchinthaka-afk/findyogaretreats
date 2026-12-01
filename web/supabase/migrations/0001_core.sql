-- FindYogaRetreats core schema (Phase 0–1). Run in Supabase: SQL Editor → paste → Run.
-- All money is integer pence (GBP). Column names end in _pence.


-- ===========================================================================
-- People
-- ===========================================================================
create table public.profiles (
  id                    uuid primary key references auth.users(id) on delete cascade,
  email                 text not null,
  roles                 text[] not null default '{guest}',   -- guest, host, teacher, prospective_teacher, moderator, admin
  first_name            text,
  last_name             text,
  photo_url             text,
  bio                   text,
  country_of_residence  text,                                -- ISO 3166 alpha-2
  preferred_language    text not null default 'en' check (preferred_language in ('en','de','es','fr')),
  currency              text not null default 'GBP',
  yoga_level            text,
  favourite_styles      text[] not null default '{}',
  why_yoga              text,
  retreat_goals         text,
  visibility            jsonb not null default '{}',         -- which profile fields are public; private by default
  marketing_opt_in      boolean not null default false,
  created_at            timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}');
begin
  insert into public.profiles (id, email, first_name, last_name, country_of_residence, preferred_language)
  values (
    new.id, new.email,
    nullif(coalesce(m->>'first_name', split_part(coalesce(m->>'full_name', m->>'name', ''), ' ', 1)), ''),
    nullif(coalesce(m->>'last_name', regexp_replace(coalesce(m->>'full_name', m->>'name', ''), '^\S+\s*', '')), ''),
    nullif(m->>'country', ''),
    case when m->>'language' in ('en','de','es','fr') then m->>'language' else 'en' end
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Collected at booking and in the pre-arrival form. Health notes need explicit consent.
create table public.guest_private_details (
  user_id                         uuid primary key references public.profiles(id) on delete cascade,
  phone                           text,
  date_of_birth                   date,
  emergency_contact_name          text,
  emergency_contact_relationship  text,
  emergency_contact_phone         text,
  dietary_needs                   text,
  allergies                       text,
  health_notes                    text,
  health_consent                  boolean not null default false,
  health_consent_at               timestamptz,
  updated_at                      timestamptz not null default now(),
  check (health_notes is null or health_consent)
);

create table public.hosts (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid unique references public.profiles(id) on delete cascade,  -- null only for sample hosts
  name                       text not null,
  slug                       text not null unique,
  bio                        text,
  photo_url                  text,
  location                   text,
  country                    text not null default 'GB',      -- payout country for Stripe
  website                    text,                             -- internal only: never shown to guests
  stripe_account_id          text unique,
  payouts_enabled            boolean not null default false,
  verification_status        text not null default 'unverified'
                               check (verification_status in ('unverified','pending','verified','rejected','suspended')),
  trust_status               text not null default 'new' check (trust_status in ('new','standard','trusted')),
  risk_score                 numeric not null default 0,
  commission_rate            numeric(5,4),                    -- null = platform default
  referral_commission_rate   numeric(5,4),                    -- for guests the host brings via their link
  founding_host              boolean not null default false,
  insurance_expiry_date      date,
  review_note                text,
  is_sample                  boolean not null default false,
  created_at                 timestamptz not null default now()
);

create table public.teachers (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references public.profiles(id) on delete set null,
  host_id         uuid references public.hosts(id) on delete cascade,
  slug            text not null unique,
  display_name    text not null,
  photo_url       text,
  styles          text[] not null default '{}',
  certifications  jsonb not null default '[]',
  years_teaching  int,
  languages       text[] not null default '{en}',
  story           jsonb not null default '{}',
  verified        jsonb not null default '{}',
  created_at      timestamptz not null default now()
);

create table public.verifications (
  id             uuid primary key default gen_random_uuid(),
  host_id        uuid not null references public.hosts(id) on delete cascade,
  type           text not null check (type in ('id','bank','certificate','insurance','venue_call')),
  status         text not null default 'pending' check (status in ('requested','pending','passed','failed','expired')),
  evidence_path  text,                       -- path in the private host-documents bucket
  note           text,
  checked_by     uuid references public.profiles(id),
  checked_at     timestamptz,
  expires_at     date,
  created_at     timestamptz not null default now()
);
create index on public.verifications (host_id, type);

-- ===========================================================================
-- Venues and retreats
-- ===========================================================================
create table public.venues (
  id          uuid primary key default gen_random_uuid(),
  host_id     uuid not null references public.hosts(id) on delete cascade,
  name        text not null,
  country     text not null,
  region      text,
  lat         double precision,
  lng         double precision,
  timezone    text not null default 'Europe/London',
  wifi        text,
  house_rules text,
  created_at  timestamptz not null default now()
);

create table public.rooms (
  id        uuid primary key default gen_random_uuid(),
  venue_id  uuid not null references public.venues(id) on delete cascade,
  name      text not null,
  type      text not null default 'shared' check (type in ('shared','private')),
  beds      int not null default 1 check (beds between 1 and 20),
  sort      int not null default 0
);

create table public.retreats (
  id                    uuid primary key default gen_random_uuid(),
  host_id               uuid not null references public.hosts(id) on delete cascade,
  venue_id              uuid references public.venues(id) on delete set null,
  slug                  text not null unique,
  status                text not null default 'draft' check (status in ('draft','in_review','live','changes_needed','archived')),
  published_version_id  uuid,
  -- Live (last approved) content. Edits wait in retreat_versions until approved.
  title                 text not null,
  summary               text,
  description           text,
  country               text,
  location              text,
  types                 text[] not null default '{}',   -- beginner, women_only, meditation_silent, detox_wellness, surf_yoga, luxury, teacher_training
  styles                text[] not null default '{}',
  level                 text not null default 'all' check (level in ('all','beginner','intermediate','advanced')),
  days                  int not null default 7 check (days between 1 and 60),
  images                text[] not null default '{}',
  inclusions            text[] not null default '{}',
  cancellation_policy   text not null default 'moderate' check (cancellation_policy in ('flexible','moderate','strict')),
  balance_rule          text not null default '30_days_before' check (balance_rule in ('30_days_before','on_arrival')),
  review_note           text,
  submitted_at          timestamptz,
  published_at          timestamptz,
  is_sample             boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index on public.retreats (status);
create index on public.retreats (host_id);

create table public.retreat_versions (
  id           uuid primary key default gen_random_uuid(),
  retreat_id   uuid not null references public.retreats(id) on delete cascade,
  content      jsonb not null,
  status       text not null default 'draft' check (status in ('draft','in_review','approved','changes_needed','superseded')),
  scan_flags   jsonb not null default '[]',   -- contact details / links found automatically
  note         text,
  created_by   uuid references public.profiles(id),
  submitted_at timestamptz,
  reviewed_by  uuid references public.profiles(id),
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index on public.retreat_versions (retreat_id, created_at desc);
alter table public.retreats add constraint retreats_published_version_fk
  foreign key (published_version_id) references public.retreat_versions(id) on delete set null;

create table public.retreat_teachers (
  retreat_id  uuid references public.retreats(id) on delete cascade,
  teacher_id  uuid references public.teachers(id) on delete cascade,
  primary key (retreat_id, teacher_id)
);

-- Room choices guests pick at booking (price supplement on top of the date's price).
create table public.retreat_room_options (
  id                uuid primary key default gen_random_uuid(),
  retreat_id        uuid not null references public.retreats(id) on delete cascade,
  name              text not null,
  description       text,
  supplement_pence  int not null default 0 check (supplement_pence >= 0),
  sort              int not null default 0,
  active            boolean not null default true
);

create table public.retreat_dates (
  id                  uuid primary key default gen_random_uuid(),
  retreat_id          uuid not null references public.retreats(id) on delete cascade,
  start_date          date not null,
  end_date            date not null,
  capacity            int not null check (capacity >= 0),
  price_pp_pence      int not null check (price_pp_pence > 0),
  deposit_pp_pence    int not null check (deposit_pp_pence > 0),
  spots_left          int not null default 0,          -- kept up to date by refresh_spots()
  status              text not null default 'open' check (status in ('open','closed','cancelled')),
  check (end_date >= start_date),
  check (deposit_pp_pence <= price_pp_pence)
);
create index on public.retreat_dates (retreat_id, start_date);

-- ===========================================================================
-- Bookings and money
-- ===========================================================================
create table public.bookings (
  id                     uuid primary key default gen_random_uuid(),
  ref                    text not null unique,
  guest_id               uuid not null references public.profiles(id),
  host_id                uuid not null references public.hosts(id),
  retreat_id             uuid not null references public.retreats(id),
  retreat_date_id        uuid not null references public.retreat_dates(id),
  room_option_id         uuid references public.retreat_room_options(id),
  room_choice            text,
  guests_count           int not null check (guests_count between 1 and 8),
  total_pence            int not null,
  deposit_pence          int not null,     -- charged at checkout (equals total when paying in full)
  balance_pence          int not null,     -- total - deposit
  balance_due_date       date,             -- null when paid in full or paid on arrival
  balance_rule           text not null,
  amount_paid_pence      int not null default 0,
  amount_refunded_pence  int not null default 0,
  commission_rate        numeric(5,4) not null,
  referral               boolean not null default false,
  cancellation_policy    text not null,
  status                 text not null default 'pending_payment'
                           check (status in ('pending_payment','confirmed','cancelled','completed','expired')),
  booked_at              timestamptz,
  cooling_off_until      timestamptz,
  card_region            text check (card_region in ('uk','europe','international')),
  stripe_payment_intent_ids text[] not null default '{}',
  on_hold                boolean not null default false,
  hold_reason            text,
  cancelled_by           text check (cancelled_by in ('guest','host','moderator','system')),
  cancelled_at           timestamptz,
  cancel_reason          text,
  created_at             timestamptz not null default now()
);
create index on public.bookings (guest_id);
create index on public.bookings (host_id);
create index on public.bookings (retreat_date_id);

create table public.booking_guest_info (
  booking_id               uuid primary key references public.bookings(id) on delete cascade,
  arrival_local            timestamp,          -- venue local time
  departure_local          timestamp,
  flight_number            text,
  pickup_needed            boolean,
  travel_plan              text check (travel_plan in ('retreat_only','part_of_longer_trip','continuous_travel')),
  yoga_level               text,
  room_id                  uuid references public.rooms(id) on delete set null,
  host_notes               text,               -- private to the host
  pre_arrival_form_status  text not null default 'not_sent' check (pre_arrival_form_status in ('not_sent','sent','completed')),
  updated_at               timestamptz not null default now()
);

create table public.payments (
  id                     uuid primary key default gen_random_uuid(),
  booking_id             uuid not null references public.bookings(id) on delete cascade,
  kind                   text not null check (kind in ('deposit','balance','full')),
  amount_pence           int not null,
  status                 text not null default 'pending'
                           check (status in ('pending','paid','failed','cancelled','refunded','partially_refunded')),
  stripe_session_id      text unique,
  stripe_payment_intent  text,
  stripe_charge_id       text,
  card_country           text,
  card_region            text check (card_region in ('uk','europe','international')),
  amount_refunded_pence  int not null default 0,
  paid_at                timestamptz,
  created_at             timestamptz not null default now()
);
create index on public.payments (booking_id);

-- What each payment means for the host, and when it is released from escrow.
create table public.payouts (
  id                     uuid primary key default gen_random_uuid(),
  booking_id             uuid not null references public.bookings(id) on delete cascade,
  payment_id             uuid not null references public.payments(id) on delete cascade,
  host_id                uuid not null references public.hosts(id),
  kind                   text not null check (kind in ('main','holdback')),
  amount_pence           int not null,         -- to the host
  commission_pence       int not null,
  card_fee_pence         int not null,         -- international card top-up
  release_date           date not null,
  status                 text not null default 'scheduled' check (status in ('scheduled','released','cancelled','failed')),
  stripe_transfer_id     text,
  reversed_pence         int not null default 0,
  released_at            timestamptz,
  error                  text,
  created_at             timestamptz not null default now()
);
create index on public.payouts (status, release_date);
create index on public.payouts (host_id);

create table public.email_jobs (
  id             uuid primary key default gen_random_uuid(),
  booking_id     uuid references public.bookings(id) on delete cascade,
  type           text not null,
  scheduled_for  timestamptz not null,
  sent_at        timestamptz,
  cancelled_at   timestamptz,
  error          text,
  created_at     timestamptz not null default now(),
  unique (booking_id, type)
);
create index on public.email_jobs (scheduled_for) where sent_at is null and cancelled_at is null;

create table public.schedules (
  id               uuid primary key default gen_random_uuid(),
  retreat_date_id  uuid not null unique references public.retreat_dates(id) on delete cascade,
  days             jsonb not null default '[]',   -- [{ title, items: [{ time, title, kind, note }] }]
  welcome_note     text,
  template         text not null default 'classic',
  colours          jsonb not null default '{}',
  published_at     timestamptz,
  version          int not null default 0,
  updated_at       timestamptz not null default now()
);

-- ===========================================================================
-- Messages, follows, wishlist, contact, moderation log
-- ===========================================================================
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
create table public.messages (
  id               uuid primary key default gen_random_uuid(),
  thread_id        uuid not null references public.threads(id) on delete cascade,
  sender_id        uuid not null references public.profiles(id) on delete cascade,
  body             text not null check (length(body) between 1 and 5000),
  blocked_content  boolean not null default false,
  scan_result      jsonb,
  read_at          timestamptz,
  created_at       timestamptz not null default now()
);
create index on public.messages (thread_id, created_at);

create table public.host_follows (
  user_id     uuid references public.profiles(id) on delete cascade,
  host_id     uuid references public.hosts(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, host_id)
);

create table public.wishlist_items (
  user_id     uuid references public.profiles(id) on delete cascade,
  retreat_id  uuid references public.retreats(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, retreat_id)
);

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
  entity        text not null,
  entity_id     uuid not null,
  moderator_id  uuid references public.profiles(id),
  action        text not null,
  note          text,
  created_at    timestamptz not null default now()
);

-- ===========================================================================
-- Availability. Places are held while a checkout is open (max 1 hour), so we
-- never take money for a place that isn't there.
-- ===========================================================================
create function public.booked_places(p_date uuid) returns int language sql stable set search_path = public as $$
  select coalesce(sum(b.guests_count), 0)::int from public.bookings b
  where b.retreat_date_id = p_date
    and (b.status in ('confirmed','completed')
         or (b.status = 'pending_payment' and b.created_at > now() - interval '65 minutes'))
$$;

create function public.spaces_left(p_date uuid) returns int language sql stable set search_path = public as $$
  select d.capacity - public.booked_places(d.id) from public.retreat_dates d where d.id = p_date
$$;

create function public.refresh_spots() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.retreat_dates set spots_left = greatest(0, public.spaces_left(id))
  where id = coalesce(new.retreat_date_id, old.retreat_date_id);
  return null;
end $$;
create trigger bookings_refresh_spots after insert or update of status, guests_count or delete on public.bookings
for each row execute function public.refresh_spots();

create function public.refresh_spots_on_date() returns trigger language plpgsql set search_path = public as $$
begin
  new.spots_left := greatest(0, new.capacity - public.booked_places(new.id));
  return new;
end $$;
create trigger retreat_dates_spots before insert or update of capacity on public.retreat_dates
for each row execute function public.refresh_spots_on_date();

-- Creates a pending booking only if enough places are free (row lock stops double-booking).
create function public.create_booking(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare d public.retreat_dates; new_id uuid;
begin
  select * into d from public.retreat_dates where id = (p->>'retreat_date_id')::uuid for update;
  if d.id is null or d.status <> 'open' then raise exception 'date_unavailable'; end if;
  if public.spaces_left(d.id) < (p->>'guests_count')::int then raise exception 'not_enough_places'; end if;
  insert into public.bookings (ref, guest_id, host_id, retreat_id, retreat_date_id, room_option_id, room_choice, guests_count,
    total_pence, deposit_pence, balance_pence, balance_due_date, balance_rule, commission_rate, referral, cancellation_policy)
  values (p->>'ref', (p->>'guest_id')::uuid, (p->>'host_id')::uuid, (p->>'retreat_id')::uuid, d.id,
    nullif(p->>'room_option_id','')::uuid, p->>'room_choice', (p->>'guests_count')::int,
    (p->>'total_pence')::int, (p->>'deposit_pence')::int, (p->>'balance_pence')::int, nullif(p->>'balance_due_date','')::date,
    p->>'balance_rule', (p->>'commission_rate')::numeric, coalesce((p->>'referral')::boolean, false), p->>'cancellation_policy')
  returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.create_booking(jsonb) from public, anon, authenticated;

-- ===========================================================================
-- Row level security. The app's server uses the service key after checking who
-- is signed in; these policies make direct access with a user's key safe too.
-- ===========================================================================
create function public.is_moderator() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and roles && array['moderator','admin'])
$$;
create function public.my_host_id() returns uuid language sql stable security definer set search_path = public as $$
  select id from public.hosts where user_id = auth.uid()
$$;
-- Hosts see a guest's details only for their own confirmed bookings, until 30 days after the retreat ends.
create function public.host_sees_booking(p_booking uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bookings b join public.retreat_dates d on d.id = b.retreat_date_id
    where b.id = p_booking and b.host_id = public.my_host_id()
      and b.status in ('confirmed','completed') and d.end_date + 30 >= current_date)
$$;
create function public.host_sees_guest(p_guest uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bookings b join public.retreat_dates d on d.id = b.retreat_date_id
    where b.guest_id = p_guest and b.host_id = public.my_host_id()
      and b.status in ('confirmed','completed') and d.end_date + 30 >= current_date)
$$;

do $$ declare t text; begin
  foreach t in array array['profiles','guest_private_details','hosts','teachers','verifications','venues','rooms','retreats',
    'retreat_versions','retreat_teachers','retreat_room_options','retreat_dates','bookings','booking_guest_info','payments',
    'payouts','email_jobs','schedules','threads','messages','host_follows','wishlist_items','contact_messages','moderation_log']
  loop execute format('alter table public.%I enable row level security', t); end loop;
end $$;

-- Profiles
create policy profiles_self on public.profiles for select using (id = auth.uid() or public.is_moderator() or public.host_sees_guest(id));
create function public.my_roles() returns text[] language sql stable security definer set search_path = public as $$
  select roles from public.profiles where id = auth.uid()
$$;
create policy profiles_update_self on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and roles = public.my_roles());   -- users can't give themselves roles
create policy gpd_self on public.guest_private_details for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy gpd_host on public.guest_private_details for select using (public.host_sees_guest(user_id) or public.is_moderator());

-- Public catalogue
create policy hosts_public on public.hosts for select using (verification_status = 'verified' or is_sample or user_id = auth.uid() or public.is_moderator());
create policy teachers_public on public.teachers for select using (true);
create policy retreats_public on public.retreats for select using (status = 'live' or host_id = public.my_host_id() or public.is_moderator());
create policy room_options_public on public.retreat_room_options for select
  using (exists (select 1 from public.retreats r where r.id = retreat_id and (r.status = 'live' or r.host_id = public.my_host_id())) or public.is_moderator());
create policy dates_public on public.retreat_dates for select
  using (exists (select 1 from public.retreats r where r.id = retreat_id and (r.status = 'live' or r.host_id = public.my_host_id())) or public.is_moderator());
create policy retreat_teachers_public on public.retreat_teachers for select using (true);
create policy venues_public on public.venues for select using (true);
create policy rooms_host on public.rooms for select using (exists (select 1 from public.venues v where v.id = venue_id and v.host_id = public.my_host_id()) or public.is_moderator());

-- Host-only
create policy versions_host on public.retreat_versions for select using (exists (select 1 from public.retreats r where r.id = retreat_id and r.host_id = public.my_host_id()) or public.is_moderator());
create policy verifications_host on public.verifications for select using (host_id = public.my_host_id() or public.is_moderator());
create policy payouts_host on public.payouts for select using (host_id = public.my_host_id() or public.is_moderator());

-- Bookings: guests see their own; hosts see their own bookings (personal details are in other tables, gated above)
create policy bookings_read on public.bookings for select using (guest_id = auth.uid() or host_id = public.my_host_id() or public.is_moderator());
create policy bgi_guest on public.booking_guest_info for select
  using (exists (select 1 from public.bookings b where b.id = booking_id and b.guest_id = auth.uid()) or public.host_sees_booking(booking_id) or public.is_moderator());
create policy payments_read on public.payments for select
  using (exists (select 1 from public.bookings b where b.id = booking_id and b.guest_id = auth.uid()) or public.is_moderator());
create policy schedules_read on public.schedules for select using (
  exists (select 1 from public.retreat_dates d join public.retreats r on r.id = d.retreat_id where d.id = retreat_date_id and r.host_id = public.my_host_id())
  or exists (select 1 from public.bookings b where b.retreat_date_id = schedules.retreat_date_id and b.guest_id = auth.uid() and b.status in ('confirmed','completed'))
  or public.is_moderator());

-- Messages
create policy threads_read on public.threads for select using (guest_id = auth.uid() or host_id = public.my_host_id() or public.is_moderator());
create policy messages_read on public.messages for select using (exists (select 1 from public.threads t where t.id = thread_id and (t.guest_id = auth.uid() or t.host_id = public.my_host_id())) or public.is_moderator());

-- Personal lists
create policy follows_self on public.host_follows for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy wishlist_self on public.wishlist_items for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- contact_messages, email_jobs, moderation_log: no policies = server only.

-- ===========================================================================
-- Storage: public retreat photos; private host documents (certificates, insurance)
-- ===========================================================================
insert into storage.buckets (id, name, public) values ('retreat-photos', 'retreat-photos', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('host-documents', 'host-documents', false) on conflict (id) do nothing;

create policy "photos: upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'retreat-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'retreat-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documents: upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'host-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documents: read own" on storage.objects for select to authenticated
  using (bucket_id = 'host-documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_moderator()));
