-- Tables for Phases 2–4 (reviews, complaints, media, community, cards, risk, alerts, courses, print).
-- Created now so the data model is complete. Row level security is on with no policies,
-- so only the server can use them until each feature is built.

create table public.reviews (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null unique references public.bookings(id) on delete cascade,  -- verified stays only
  rating       int not null check (rating between 1 and 5),
  text         text,
  guest_level  text,
  travelled_solo boolean,
  host_reply   text,
  published    boolean not null default true,   -- every verified review is published, negative ones too
  created_at   timestamptz not null default now()
);

create table public.complaints (
  id                 uuid primary key default gen_random_uuid(),
  booking_id         uuid not null references public.bookings(id) on delete cascade,
  stage              text not null check (stage in ('during','after')),
  category           text not null check (category in ('everyday','safety','harassment')),
  status             text not null default 'open' check (status in ('open','awaiting_host','deciding','closed')),
  description        text,
  evidence_paths     text[] not null default '{}',
  host_response      text,
  host_response_due  timestamptz,
  outcome            text check (outcome in ('partial_refund','credit','not_upheld')),
  outcome_pence      int,
  safe_exit_used     boolean not null default false,
  created_at         timestamptz not null default now()
);

create table public.media (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null references public.profiles(id) on delete cascade,
  type               text not null check (type in ('photo','reel')),
  url                text not null,
  moderation_status  text not null default 'in_review' check (moderation_status in ('in_review','live','changes_needed','removed')),
  scan_result        jsonb,
  live_version       boolean not null default false,
  created_at         timestamptz not null default now()
);

create table public.community_posts (
  id                  uuid primary key default gen_random_uuid(),
  author_id           uuid not null references public.profiles(id) on delete cascade,
  topic               text not null check (topic in ('solo_travel','first_retreat','destinations','women_only','teacher_training','prospective_teachers')),
  retreat_id          uuid references public.retreats(id) on delete set null,
  title               text not null,
  body                text not null,
  accepted_answer_id  uuid,
  status              text not null default 'live' check (status in ('live','flagged','removed')),
  created_at          timestamptz not null default now()
);
create table public.community_answers (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.community_posts(id) on delete cascade,
  author_id   uuid not null references public.profiles(id) on delete cascade,
  body        text not null,
  status      text not null default 'live' check (status in ('live','flagged','removed')),
  created_at  timestamptz not null default now()
);
alter table public.community_posts add foreign key (accepted_answer_id) references public.community_answers(id) on delete set null;
create table public.votes (
  user_id    uuid references public.profiles(id) on delete cascade,
  answer_id  uuid references public.community_answers(id) on delete cascade,
  value      int not null check (value in (-1, 1)),
  primary key (user_id, answer_id)
);

create table public.retreat_cards (
  id           uuid primary key default gen_random_uuid(),
  guest_id     uuid references public.profiles(id) on delete cascade,
  host_id      uuid references public.hosts(id) on delete cascade,
  booking_id   uuid references public.bookings(id) on delete set null,
  rarity_tier  text not null check (rarity_tier in ('first_retreat','silent_retreat','fifth_retreat','new_country','teacher_training')),
  set_name     text not null,
  card_number  int not null,
  created_at   timestamptz not null default now()
);

create table public.risk_signals (
  id           uuid primary key default gen_random_uuid(),
  host_id      uuid not null references public.hosts(id) on delete cascade,
  signal_type  text not null,
  weight       numeric not null,
  detail       jsonb,
  created_at   timestamptz not null default now()
);

create table public.mystery_tests (
  id           uuid primary key default gen_random_uuid(),
  host_id      uuid not null references public.hosts(id) on delete cascade,
  status       text not null default 'proposed' check (status in ('proposed','approved','sent','passed','failed','cancelled')),
  approved_by  uuid references public.profiles(id),
  result       text,
  created_at   timestamptz not null default now()
);

create table public.travel_alerts (
  id                 uuid primary key default gen_random_uuid(),
  country            text not null,
  source             text not null,
  severity           text not null check (severity in ('info','important','urgent')),
  draft_message      text,
  affected_bookings  uuid[] not null default '{}',
  status             text not null default 'flagged' check (status in ('flagged','approved','sent','dismissed')),
  approved_by        uuid references public.profiles(id),
  created_at         timestamptz not null default now()
);

create table public.courses (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  title       text not null,
  tier        text not null check (tier in ('free','paid')),
  created_at  timestamptz not null default now()
);
create table public.course_modules (
  id         uuid primary key default gen_random_uuid(),
  course_id  uuid not null references public.courses(id) on delete cascade,
  position   int not null,
  title      text not null,
  body       text,
  tool       text
);
create table public.course_progress (
  user_id       uuid references public.profiles(id) on delete cascade,
  module_id     uuid references public.course_modules(id) on delete cascade,
  completed_at  timestamptz,
  primary key (user_id, module_id)
);
create table public.certificates (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  course_id  uuid not null references public.courses(id) on delete cascade,
  issued_at  timestamptz not null default now(),
  hours      numeric
);

create table public.merch_designs (
  id                 uuid primary key default gen_random_uuid(),
  host_id            uuid not null references public.hosts(id) on delete cascade,
  template           text not null,
  status             text not null default 'draft' check (status in ('draft','approved','live','retired')),
  provider_order_id  text,
  created_at         timestamptz not null default now()
);
create table public.booklet_orders (
  id                 uuid primary key default gen_random_uuid(),
  host_id            uuid not null references public.hosts(id) on delete cascade,
  retreat_date_id    uuid references public.retreat_dates(id) on delete set null,
  template           text not null,
  status             text not null default 'draft' check (status in ('draft','ordered','printing','shipped','cancelled')),
  provider_order_id  text,
  created_at         timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['reviews','complaints','media','community_posts','community_answers','votes','retreat_cards',
    'risk_signals','mystery_tests','travel_alerts','courses','course_modules','course_progress','certificates',
    'merch_designs','booklet_orders']
  loop execute format('alter table public.%I enable row level security', t); end loop;
end $$;

create policy reviews_public on public.reviews for select using (published);
