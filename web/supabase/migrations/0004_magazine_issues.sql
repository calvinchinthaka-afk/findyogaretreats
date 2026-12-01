-- The quarterly Magazine: issues made of pages, advertising, and the reader list
-- (people who download the PDF and agree to receive future issues).

create table public.magazine_issues (
  id            uuid primary key default gen_random_uuid(),
  number        int not null unique check (number > 0),
  slug          text not null unique,              -- e.g. issue-1
  title         text not null,                     -- e.g. Winter 2026/27
  description   text,
  cover_url     text,
  status        text not null default 'draft' check (status in ('draft','published')),
  pdf_url       text,                              -- the downloadable edition (Storage: magazine bucket)
  downloads     int not null default 0,
  published_at  timestamptz,
  created_at    timestamptz not null default now()
);

create table public.magazine_ads (
  id             uuid primary key default gen_random_uuid(),
  advertiser     text not null,
  contact_name   text,
  contact_email  text not null,
  website        text,
  size           text not null default 'full' check (size in ('full','half','inside_cover','back_cover')),
  wanted_issue   text,                             -- what the advertiser asked for
  message        text,
  -- the advert itself, once agreed
  headline       text,
  body           text,
  image_url      text,
  link_url       text,
  status         text not null default 'enquiry' check (status in ('enquiry','booked','ready','live','declined')),
  issue_id       uuid references public.magazine_issues(id) on delete set null,
  price_pence    int,
  notes          text,                             -- internal
  created_at     timestamptz not null default now()
);

create table public.magazine_pages (
  id         uuid primary key default gen_random_uuid(),
  issue_id   uuid not null references public.magazine_issues(id) on delete cascade,
  position   int not null check (position >= 0),
  layout     text not null check (layout in ('cover','contents','feature','photo','quote','list','ad','back')),
  content    jsonb not null default '{}',   -- { kicker, title, standfirst, body, image, quote, by, items[], link, link_label }
  host_id    uuid references public.hosts(id) on delete set null,          -- featured host ("As seen in")
  article_id uuid references public.articles(id) on delete set null,       -- the longer Journal piece
  ad_id      uuid references public.magazine_ads(id) on delete set null,
  unique (issue_id, position)
);

create table public.newsletter_subscribers (
  id               uuid primary key default gen_random_uuid(),
  email            text not null unique,
  source           text not null default 'magazine',
  consent_at       timestamptz not null default now(),
  unsubscribed_at  timestamptz,
  created_at       timestamptz not null default now()
);

alter table public.magazine_issues enable row level security;
alter table public.magazine_pages enable row level security;
alter table public.magazine_ads enable row level security;
alter table public.newsletter_subscribers enable row level security;

create policy issues_public on public.magazine_issues for select using (status = 'published' or public.is_moderator());
create policy pages_public on public.magazine_pages for select
  using (exists (select 1 from public.magazine_issues i where i.id = issue_id and i.status = 'published') or public.is_moderator());
-- Ads and subscribers: server only (contact details are private).

-- Hosts featured in a published issue get the "As seen in the magazine" badge.
create view public.magazine_featured_hosts with (security_invoker = true) as
  select distinct p.host_id, i.number, i.slug, i.title
  from public.magazine_pages p join public.magazine_issues i on i.id = p.issue_id
  where p.host_id is not null and i.status = 'published';

-- PDFs and magazine images (public files; only moderators upload).
insert into storage.buckets (id, name, public) values ('magazine', 'magazine', true) on conflict (id) do nothing;
create policy "magazine: moderators upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'magazine' and public.is_moderator());
create policy "magazine: moderators delete" on storage.objects for delete to authenticated
  using (bucket_id = 'magazine' and public.is_moderator());
