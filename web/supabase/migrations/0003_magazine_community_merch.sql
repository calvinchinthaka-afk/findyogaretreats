-- Magazine, community read access and merch details.

create table public.articles (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  title         text not null,
  excerpt       text,
  body          text not null default '',        -- paragraphs separated by blank lines; "## " starts a heading
  cover_url     text,
  kind          text not null default 'story' check (kind in ('story','spotlight','guide','graduate','host_of_season','beginner','sponsored')),
  author_name   text,
  host_id       uuid references public.hosts(id) on delete set null,   -- featured host (gets the "Featured in our magazine" badge)
  retreat_id    uuid references public.retreats(id) on delete set null,
  status        text not null default 'draft' check (status in ('draft','published')),
  featured      boolean not null default false,
  published_at  timestamptz,
  created_at    timestamptz not null default now()
);
alter table public.articles enable row level security;
create policy articles_public on public.articles for select using (status = 'published' or public.is_moderator());

alter table public.merch_designs
  add column product      text not null default 'tote' check (product in ('tote','tshirt','hoodie','bottle')),
  add column design       jsonb not null default '{}',    -- { line1, line2, colour, ink }
  add column price_pence  int not null default 2200,
  add column host_approved boolean not null default false;
create policy merch_public on public.merch_designs for select using (status = 'live' or host_id = public.my_host_id() or public.is_moderator());

-- Orders are recorded here; they are sent to the print partner (Printify) once it's connected.
create table public.merch_orders (
  id           uuid primary key default gen_random_uuid(),
  design_id    uuid not null references public.merch_designs(id) on delete cascade,
  user_id      uuid references public.profiles(id) on delete set null,
  size         text,
  quantity     int not null default 1 check (quantity between 1 and 50),
  status       text not null default 'requested' check (status in ('requested','paid','sent_to_printer','shipped','cancelled')),
  provider_order_id text,
  created_at   timestamptz not null default now()
);
alter table public.merch_orders enable row level security;
create policy merch_orders_self on public.merch_orders for select using (user_id = auth.uid() or public.is_moderator());

-- Community is public to read (live posts only).
create policy posts_public on public.community_posts for select using (status = 'live' or author_id = auth.uid() or public.is_moderator());
create policy answers_public on public.community_answers for select using (status = 'live' or author_id = auth.uid() or public.is_moderator());
create policy votes_public on public.votes for select using (true);
