-- Payments recorded in one step, one money job at a time per booking, and schedule drafts kept apart from what guests see.

-- 1. A paid checkout: the payment, the booking and the place are settled together, so a guest is never charged
--    without a booking. Answers 'confirmed', 'added', 'already', or 'refund' when there is no place to give them.
create or replace function public.record_payment(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare pay public.payments; b public.bookings; d public.retreat_dates; is_first boolean;
begin
  select * into pay from public.payments where id = (p->>'payment_id')::uuid for update;
  if pay.id is null then raise exception 'no_payment'; end if;
  if pay.status in ('paid','refunded','partially_refunded') then return 'already'; end if;
  -- Same lock order as create_booking and move_booking: the date first, then the booking.
  select x.* into d from public.retreat_dates x join public.bookings k on k.retreat_date_id = x.id where k.id = pay.booking_id;
  if d.source = 'open' then perform 1 from public.retreats where id = d.retreat_id for update; end if;
  select * into d from public.retreat_dates where id = d.id for update;
  select * into b from public.bookings where id = pay.booking_id for update;
  if b.status = 'cancelled' or b.amount_paid_pence + pay.amount_pence > b.total_pence then return 'refund'; end if;
  if b.status = 'expired' then
    if d.status = 'cancelled' or d.start_date <= current_date then return 'refund'; end if;
    begin
      perform public.check_fits(d, b.guests_count, b.room_option_id, b.extra_nights, b.id);
    exception when raise_exception then return 'refund';
    end;
  end if;
  is_first := b.status in ('pending_payment','expired');
  update public.payments set status = 'paid', paid_at = now(), stripe_payment_intent = p->>'intent_id', stripe_charge_id = p->>'charge_id',
    card_country = p->>'card_country', card_region = p->>'card_region' where id = pay.id;
  update public.bookings set
    amount_paid_pence = b.amount_paid_pence + pay.amount_pence,
    status = case when b.status = 'completed' then 'completed' else 'confirmed' end,
    stripe_payment_intent_ids = case when p->>'intent_id' is null then b.stripe_payment_intent_ids else b.stripe_payment_intent_ids || (p->>'intent_id') end,
    booked_at = case when is_first then now() else b.booked_at end,
    cooling_off_until = case when is_first then (p->>'cooling_off_until')::timestamptz else b.cooling_off_until end,
    card_region = case when is_first then p->>'card_region' else b.card_region end
  where id = b.id;
  insert into public.booking_guest_info (booking_id) values (b.id) on conflict (booking_id) do nothing;
  return case when is_first then 'confirmed' else 'added' end;
end $$;
revoke execute on function public.record_payment(jsonb) from public, anon, authenticated;

-- 2. Refunds, payouts and moves for one booking never overlap. A job that dies lets go after two minutes.
alter table public.bookings add column if not exists money_lock timestamptz;
create or replace function public.take_money_lock(p_booking uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.bookings set money_lock = now() where id = p_booking and (money_lock is null or money_lock < now() - interval '2 minutes');
  return found;
end $$;
revoke execute on function public.take_money_lock(uuid) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.record_payment(jsonb), public.take_money_lock(uuid) to service_role;
  end if;
end $$;

-- 3. Changes to a published schedule wait here until the host publishes them. Read on the server only.
alter table public.schedules add column if not exists draft jsonb;
revoke select on public.schedules from anon, authenticated;
grant select (id, retreat_date_id, days, welcome_note, template, version, published_at, updated_at) on public.schedules to authenticated;
