-- 1. Host onboarding answers and the price-check link. Both are for our team only.
alter table public.hosts add column if not exists application jsonb not null default '{}';
alter table public.retreats add column if not exists price_check_url text;

-- 2. Private columns. Row-level security decides which ROWS the public key can read, not which columns,
--    so host websites, risk scores, commission, Stripe ids, moderator notes, venue wi-fi and exact map
--    positions could be read by anyone. The app reads these on the server; browsers get a safe list only.
revoke select on public.hosts, public.venues, public.retreats from anon, authenticated;

grant select (id, name, slug, bio, photo_url, location, verification_status, trust_status, founding_host, is_sample, created_at)
  on public.hosts to anon, authenticated;
grant select (user_id) on public.hosts to authenticated;          -- "do I have a host account?" after sign-in

grant select (id, host_id, name, country, region, timezone) on public.venues to anon, authenticated;

grant select (id, host_id, venue_id, slug, title, summary, description, country, location, types, styles, level, days, images,
  inclusions, cancellation_policy, balance_rule, details, status, published_version_id, published_at, is_sample, created_at, updated_at)
  on public.retreats to anon, authenticated;

-- Who voted for what, and which login a teacher uses, aren't public either.
revoke select on public.votes, public.teachers from anon, authenticated;
grant select (id, host_id, slug, display_name, photo_url, years_teaching, styles, languages, certifications, story, location, country,
  expertise, tagline, featured, is_sample, created_at) on public.teachers to anon, authenticated;

-- 3. Profiles are only changed by the server. Direct edits would let someone put another person's email on
--    their own profile and receive that person's notifications.
revoke update on public.profiles from anon, authenticated;

-- 4. Trigger functions don't need to be callable through the API. The triggers themselves still run.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.refresh_spots() from public, anon, authenticated;
revoke execute on function public.refresh_spots_on_date() from public, anon, authenticated;
