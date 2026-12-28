-- Early bird prices, last day to book, places per room type, extras and transfers sold at checkout,
-- extra nights, open-all-year calendars and moving a booking to another date.

-- 1. What the host sells and the booking rules. Live straight away, like dates. The app reads it on the server,
--    so it is not granted to the public key (see 0010).
alter table public.retreats add column if not exists booking_options jsonb not null default '{}';

-- 2. Dates: early bird, last day to book, and which dates come from an open-all-year calendar.
alter table public.retreat_dates
  add column if not exists early_price_pp_pence int,
  add column if not exists early_until date,
  add column if not exists book_by date,
  add column if not exists source text not null default 'host' check (source in ('host','open')),
  add constraint retreat_dates_early check (
    (early_price_pp_pence is null and early_until is null)
    or (early_until is not null and early_price_pp_pence >= deposit_pp_pence and early_price_pp_pence < price_pp_pence));
create unique index if not exists retreat_dates_open_start on public.retreat_dates (retreat_id, start_date) where source = 'open';

-- 3. How many rooms (or beds, for shared rooms) of each type. Empty = only the date's places count.
alter table public.retreat_room_options add column if not exists quantity int check (quantity between 1 and 200);

-- 4. What was agreed at checkout is copied onto the booking, so later edits never change it.
alter table public.bookings
  add column if not exists extras jsonb not null default '[]',
  add column if not exists extras_pence int not null default 0 check (extras_pence >= 0),
  add column if not exists extra_nights int not null default 0 check (extra_nights between 0 and 30),
  add column if not exists moved_from date,
  add column if not exists moved_at timestamptz;
create index if not exists bookings_room_option on public.bookings (room_option_id);

-- ===========================================================================
-- Availability. A set date counts its own bookings. Open-all-year stays overlap, so for those we count the
-- busiest night across every open stay of the retreat.
-- ===========================================================================
create function public.peak_booked(p_retreat uuid, p_date uuid, p_source text, p_from date, p_to date,
  p_option uuid default null, p_skip uuid default null)
returns int language sql stable set search_path = public as $$
  select coalesce(max(n), 0)::int from (
    select sum(case when p_option is null or o.kind in ('shared','dorm') then b.guests_count
                    else ceil(b.guests_count::numeric / greatest(o.sleeps, 1)) end) as n
    from generate_series(p_from::timestamp, greatest(p_to - 1, p_from)::timestamp, interval '1 day') as night
    join public.retreat_dates d on d.retreat_id = p_retreat and (d.id = p_date or (p_source = 'open' and d.source = 'open'))
    join public.bookings b on b.retreat_date_id = d.id
    left join public.retreat_room_options o on o.id = b.room_option_id
    where (b.status in ('confirmed','completed') or (b.status = 'pending_payment' and b.created_at > now() - interval '65 minutes'))
      and (p_option is null or b.room_option_id = p_option)
      and (p_skip is null or b.id <> p_skip)
      and (p_source <> 'open' or (night::date >= d.start_date and night::date < greatest(d.end_date + b.extra_nights, d.start_date + 1)))
    group by night) x
$$;

create or replace function public.booked_places(p_date uuid) returns int language sql stable set search_path = public as $$
  select coalesce((select public.peak_booked(d.retreat_id, d.id, d.source, d.start_date, d.end_date) from public.retreat_dates d where d.id = p_date), 0)
$$;

create or replace function public.refresh_spots_on_date() returns trigger language plpgsql set search_path = public as $$
begin
  new.spots_left := greatest(0, new.capacity - public.peak_booked(new.retreat_id, new.id, new.source, new.start_date, new.end_date));
  return new;
end $$;
drop trigger retreat_dates_spots on public.retreat_dates;
create trigger retreat_dates_spots before insert or update of capacity, start_date, end_date on public.retreat_dates
for each row execute function public.refresh_spots_on_date();

create or replace function public.refresh_spots() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- The date itself (both dates when a booking moves), plus open stays that could share a night with it.
  update public.retreat_dates x set spots_left = greatest(0, public.spaces_left(x.id))
  from public.retreat_dates d
  where d.id in (new.retreat_date_id, old.retreat_date_id)
    and (x.id = d.id or (d.source = 'open' and x.source = 'open' and x.retreat_id = d.retreat_id
      and x.start_date < d.end_date + 31 and x.end_date > d.start_date - 31));
  return null;
end $$;
drop trigger bookings_refresh_spots on public.bookings;
create trigger bookings_refresh_spots after insert or update of status, guests_count, retreat_date_id, extra_nights or delete on public.bookings
for each row execute function public.refresh_spots();

-- Rooms or beds left per date and room type, for types with a set number.
create function public.rooms_left(p_retreat uuid) returns table (date_id uuid, option_id uuid, rooms_left int)
language sql stable set search_path = public as $$
  select d.id, o.id, greatest(0, o.quantity - public.peak_booked(d.retreat_id, d.id, d.source, d.start_date, d.end_date, o.id))
  from public.retreat_dates d join public.retreat_room_options o on o.retreat_id = d.retreat_id and o.active and o.quantity is not null
  where d.retreat_id = p_retreat and d.status = 'open' and d.start_date > current_date
$$;
revoke execute on function public.rooms_left(uuid) from public, anon, authenticated;

-- Raises an error unless the stay fits. The caller must hold the locks taken by lock_date().
create function public.check_fits(d public.retreat_dates, p_guests int, p_option uuid, p_nights int, p_skip uuid default null)
returns void language plpgsql set search_path = public as $$
declare o public.retreat_room_options; units int;
begin
  if d.capacity - public.peak_booked(d.retreat_id, d.id, d.source, d.start_date, d.end_date + p_nights, null, p_skip) < p_guests then
    raise exception 'not_enough_places';
  end if;
  if p_option is null then return; end if;
  select * into o from public.retreat_room_options where id = p_option and retreat_id = d.retreat_id;
  if o.id is null then raise exception 'room_unavailable'; end if;
  units := case when o.kind in ('shared','dorm') then p_guests else ceil(p_guests::numeric / greatest(o.sleeps, 1)) end;
  if o.quantity is not null and o.quantity - public.peak_booked(d.retreat_id, d.id, d.source, d.start_date, d.end_date + p_nights, o.id, p_skip) < units then
    raise exception 'not_enough_rooms';
  end if;
end $$;
revoke execute on function public.check_fits(public.retreat_dates, int, uuid, int, uuid) from public, anon, authenticated;

-- Open stays share places, so the whole retreat is locked for those; a set date only locks itself.
create function public.lock_date(p_date uuid) returns public.retreat_dates language plpgsql set search_path = public as $$
declare d public.retreat_dates;
begin
  select * into d from public.retreat_dates where id = p_date;
  if d.source = 'open' then perform 1 from public.retreats where id = d.retreat_id for update; end if;
  select * into d from public.retreat_dates where id = p_date for update;
  if d.id is null or d.status <> 'open' or d.book_by < (now() at time zone 'Europe/London')::date then raise exception 'date_unavailable'; end if;
  return d;
end $$;
revoke execute on function public.lock_date(uuid) from public, anon, authenticated;

create or replace function public.create_booking(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare d public.retreat_dates; new_id uuid; nights int := coalesce((p->>'extra_nights')::int, 0);
begin
  d := public.lock_date((p->>'retreat_date_id')::uuid);
  perform public.check_fits(d, (p->>'guests_count')::int, nullif(p->>'room_option_id','')::uuid, nights);
  insert into public.bookings (ref, guest_id, host_id, retreat_id, retreat_date_id, room_option_id, room_choice, guests_count,
    total_pence, deposit_pence, balance_pence, balance_due_date, balance_rule, commission_rate, referral, cancellation_policy,
    extras, extras_pence, extra_nights)
  values (p->>'ref', (p->>'guest_id')::uuid, (p->>'host_id')::uuid, (p->>'retreat_id')::uuid, d.id,
    nullif(p->>'room_option_id','')::uuid, p->>'room_choice', (p->>'guests_count')::int,
    (p->>'total_pence')::int, (p->>'deposit_pence')::int, (p->>'balance_pence')::int, nullif(p->>'balance_due_date','')::date,
    p->>'balance_rule', (p->>'commission_rate')::numeric, coalesce((p->>'referral')::boolean, false), p->>'cancellation_policy',
    coalesce(p->'extras', '[]'::jsonb), coalesce((p->>'extras_pence')::int, 0), nights)
  returning id into new_id;
  return new_id;
end $$;

-- Moves a confirmed booking, once, to another date of the same retreat. The app checks the price and the refund window first.
create function public.move_booking(p_booking uuid, p_date uuid, p_balance_due date) returns void
language plpgsql security definer set search_path = public as $$
declare b public.bookings; d public.retreat_dates;
begin
  d := public.lock_date(p_date);
  select * into b from public.bookings where id = p_booking for update;
  if b.id is null or b.status <> 'confirmed' or b.moved_at is not null or b.on_hold or b.retreat_id <> d.retreat_id or b.retreat_date_id = d.id then
    raise exception 'cannot_move';
  end if;
  perform public.check_fits(d, b.guests_count, b.room_option_id, b.extra_nights, b.id);
  update public.bookings set moved_from = (select start_date from public.retreat_dates where id = b.retreat_date_id),
    moved_at = now(), retreat_date_id = d.id, balance_due_date = p_balance_due where id = b.id;
end $$;
revoke execute on function public.move_booking(uuid, uuid, date) from public, anon, authenticated;

-- The app's server key may run these; browsers can't.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.create_booking(jsonb), public.move_booking(uuid, uuid, date), public.rooms_left(uuid) to service_role;
  end if;
end $$;
