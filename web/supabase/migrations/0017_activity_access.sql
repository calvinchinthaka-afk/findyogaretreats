-- 1. Staff access levels. An admin can do everything. A moderator can only use the areas ticked for them.
alter table public.profiles add column if not exists staff_areas text[] not null default '{}';
alter table public.profiles drop constraint if exists profiles_staff_areas_check;
alter table public.profiles add constraint profiles_staff_areas_check
  check (staff_areas <@ array['retreats','hosts','bookings','community','magazine','messages']);
-- Anyone who is a moderator today keeps every area until an admin changes it.
update public.profiles set staff_areas = array['retreats','hosts','bookings','community','magazine','messages']
  where 'moderator' = any(roles) and staff_areas = '{}';

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and 'admin' = any(roles))
$$;
create or replace function public.staff_can(p_area text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid())
    and ('admin' = any(roles) or ('moderator' = any(roles) and p_area = any(staff_areas))))
$$;

-- Both only ever answer about the person asking, and the rules below need them.
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.staff_can(text) to anon, authenticated;

-- The same levels apply to anyone reading the database directly with their own sign-in.
alter policy profiles_self on public.profiles
  using (id = auth.uid() or (select public.is_admin()) or public.host_sees_guest(id));
alter policy gpd_host on public.guest_private_details
  using (public.host_sees_guest(user_id) or (select public.staff_can('bookings')));
alter policy hosts_public on public.hosts
  using (verification_status = 'verified' or is_sample or user_id = auth.uid() or (select public.staff_can('hosts')) or (select public.staff_can('retreats')));
alter policy retreats_public on public.retreats
  using (status = 'live' or host_id = public.my_host_id() or (select public.staff_can('retreats')));
alter policy room_options_public on public.retreat_room_options
  using (exists (select 1 from public.retreats r where r.id = retreat_id and (r.status = 'live' or r.host_id = public.my_host_id())) or (select public.staff_can('retreats')));
alter policy dates_public on public.retreat_dates
  using (exists (select 1 from public.retreats r where r.id = retreat_id and (r.status = 'live' or r.host_id = public.my_host_id())) or (select public.staff_can('retreats')));
alter policy rooms_host on public.rooms
  using (exists (select 1 from public.venues v where v.id = venue_id and v.host_id = public.my_host_id()) or (select public.staff_can('retreats')));
alter policy versions_host on public.retreat_versions
  using (exists (select 1 from public.retreats r where r.id = retreat_id and r.host_id = public.my_host_id()) or (select public.staff_can('retreats')));
alter policy verifications_host on public.verifications
  using (host_id = public.my_host_id() or (select public.staff_can('hosts')));
alter policy payouts_host on public.payouts
  using (host_id = public.my_host_id() or (select public.staff_can('bookings')));
alter policy bookings_read on public.bookings
  using (guest_id = auth.uid() or host_id = public.my_host_id() or (select public.staff_can('bookings')));
alter policy bgi_guest on public.booking_guest_info
  using (exists (select 1 from public.bookings b where b.id = booking_id and b.guest_id = auth.uid()) or public.host_sees_booking(booking_id) or (select public.staff_can('bookings')));
alter policy payments_read on public.payments
  using (exists (select 1 from public.bookings b where b.id = booking_id and b.guest_id = auth.uid()) or (select public.staff_can('bookings')));
alter policy schedules_read on public.schedules using (
  exists (select 1 from public.retreat_dates d join public.retreats r on r.id = d.retreat_id where d.id = retreat_date_id and r.host_id = public.my_host_id())
  or exists (select 1 from public.bookings b where b.retreat_date_id = schedules.retreat_date_id and b.guest_id = auth.uid() and b.status in ('confirmed','completed'))
  or (select public.staff_can('bookings')));
alter policy threads_read on public.threads
  using (guest_id = auth.uid() or host_id = public.my_host_id() or (select public.staff_can('messages')));
alter policy messages_read on public.messages
  using (exists (select 1 from public.threads t where t.id = thread_id and (t.guest_id = auth.uid() or t.host_id = public.my_host_id())) or (select public.staff_can('messages')));
alter policy articles_public on public.articles using (status = 'published' or (select public.staff_can('magazine')));
alter policy merch_public on public.merch_designs using (status = 'live' or host_id = public.my_host_id() or (select public.staff_can('magazine')));
alter policy merch_orders_self on public.merch_orders using (user_id = auth.uid() or (select public.staff_can('magazine')));
alter policy posts_public on public.community_posts using (status = 'live' or author_id = auth.uid() or (select public.staff_can('community')));
alter policy answers_public on public.community_answers using (status = 'live' or author_id = auth.uid() or (select public.staff_can('community')));
alter policy issues_public on public.magazine_issues using (status = 'published' or (select public.staff_can('magazine')));
alter policy pages_public on public.magazine_pages
  using (exists (select 1 from public.magazine_issues i where i.id = issue_id and i.status = 'published') or (select public.staff_can('magazine')));
alter policy "documents: read own" on storage.objects
  using (bucket_id = 'host-documents' and ((storage.foldername(name))[1] = auth.uid()::text or (select public.staff_can('hosts'))));
alter policy "magazine: moderators upload" on storage.objects with check (bucket_id = 'magazine' and (select public.staff_can('magazine')));
alter policy "magazine: moderators delete" on storage.objects using (bucket_id = 'magazine' and (select public.staff_can('magazine')));

-- 2. Activity log. The moderation log becomes one record of what staff and hosts change:
--    who, what, when, before and after, and a link. Only the server can read or write it.
alter table public.moderation_log alter column entity_id drop not null;
alter table public.moderation_log add column if not exists actor_role text;
alter table public.moderation_log drop constraint if exists moderation_log_actor_role_check;
alter table public.moderation_log add constraint moderation_log_actor_role_check check (actor_role in ('admin','moderator','host','teacher'));
alter table public.moderation_log add column if not exists host_id uuid references public.hosts(id) on delete set null;
alter table public.moderation_log add column if not exists label text;
alter table public.moderation_log add column if not exists link text;
alter table public.moderation_log add column if not exists changes jsonb not null default '[]';
alter table public.moderation_log add column if not exists last_at timestamptz;
update public.moderation_log set last_at = created_at where last_at is null;
alter table public.moderation_log alter column last_at set default now();
alter table public.moderation_log alter column last_at set not null;
-- Closing an account must not be blocked by what that person once did.
alter table public.moderation_log drop constraint if exists moderation_log_moderator_id_fkey;
alter table public.moderation_log add constraint moderation_log_moderator_id_fkey
  foreign key (moderator_id) references public.profiles(id) on delete set null;
-- Fill in what we can for actions already recorded.
update public.moderation_log l set actor_role = case when 'admin' = any(p.roles) then 'admin' else 'moderator' end
  from public.profiles p where p.id = l.moderator_id and l.actor_role is null;
update public.moderation_log l set host_id = h.id from public.hosts h where l.entity = 'host' and l.entity_id = h.id and l.host_id is null;
update public.moderation_log l set host_id = r.host_id, label = coalesce(l.label, r.title)
  from public.retreats r where l.entity = 'retreat' and l.entity_id = r.id and l.host_id is null;

create index if not exists moderation_log_time_idx on public.moderation_log (last_at desc);
create index if not exists moderation_log_person_idx on public.moderation_log (moderator_id, last_at desc);
create index if not exists moderation_log_host_idx on public.moderation_log (host_id, last_at desc);
create index if not exists moderation_log_entity_idx on public.moderation_log (entity_id, last_at desc);
revoke all on public.moderation_log from anon, authenticated;
