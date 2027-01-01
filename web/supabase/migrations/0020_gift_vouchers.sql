-- Gift vouchers. Nothing on the site uses this until GIFT_VOUCHERS=true is set.
create table if not exists public.gift_vouchers (
  id                     uuid primary key default gen_random_uuid(),
  code                   text not null unique check (code ~ '^[A-HJKMNP-Z2-9]{16}$'),
  amount_pence           int not null check (amount_pence between 100 and 200000),
  balance_pence          int not null check (balance_pence >= 0 and balance_pence <= amount_pence),
  refunded_pence         int not null default 0 check (refunded_pence >= 0),
  status                 text not null default 'active' check (status in ('active','stopped','refunded')),
  to_name                text not null check (length(to_name) <= 60),
  from_name              text not null check (length(from_name) <= 60),
  message                text not null default '' check (length(message) <= 200),
  buyer_email            text not null,
  stripe_session_id      text unique,
  stripe_payment_intent  text unique,
  stripe_charge_id       text,
  emailed_at             timestamptz,
  created_at             timestamptz not null default now()
);
-- A code is as good as money: only the website's own server can read this.
alter table public.gift_vouchers enable row level security;
revoke all on public.gift_vouchers from anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant select, insert, update, delete on public.gift_vouchers to service_role; end if;
end $$;

-- The part of a booking a voucher paid for is its own payment. A card payment for the rest points to it.
alter table public.payments add column if not exists voucher_id uuid references public.gift_vouchers(id);
alter table public.payments add column if not exists voucher_payment_id uuid references public.payments(id) on delete set null;
create index if not exists payments_voucher_idx on public.payments (voucher_id) where voucher_id is not null;

-- Sets voucher money aside while the guest pays the rest. Two people can't spend the same money.
create or replace function public.hold_voucher(p_voucher uuid, p_booking uuid, p_kind text, p_amount int) returns uuid
language plpgsql security definer set search_path = public as $$
declare v public.gift_vouchers; pay uuid;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'voucher_amount'; end if;
  select * into v from public.gift_vouchers where id = p_voucher for update;
  if v.id is null or v.status <> 'active' or v.balance_pence < p_amount then raise exception 'voucher_changed'; end if;
  update public.gift_vouchers set balance_pence = balance_pence - p_amount where id = v.id;
  insert into public.payments (booking_id, kind, amount_pence, voucher_id, stripe_charge_id) values (p_booking, p_kind, p_amount, v.id, v.stripe_charge_id) returning id into pay;
  return pay;
end $$;

-- The guest didn't finish paying, so the money goes back on the voucher. Safe to call twice.
create or replace function public.release_voucher(p_payment uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare pay public.payments;
begin
  update public.payments set status = 'cancelled' where id = p_payment and status = 'pending' and voucher_id is not null returning * into pay;
  if pay.id is null then return false; end if;
  update public.gift_vouchers set balance_pence = balance_pence + pay.amount_pence where id = pay.voucher_id;
  return true;
end $$;

-- A refund on a booking paid by voucher goes back on the voucher. p_already stops the same refund happening twice.
create or replace function public.return_to_voucher(p_payment uuid, p_amount int, p_already int) returns boolean
language plpgsql security definer set search_path = public as $$
declare pay public.payments;
begin
  update public.payments set amount_refunded_pence = amount_refunded_pence + p_amount,
    status = case when amount_refunded_pence + p_amount >= amount_pence then 'refunded' else 'partially_refunded' end
  where id = p_payment and voucher_id is not null and status in ('paid','partially_refunded') and p_amount > 0
    and amount_refunded_pence = p_already and amount_refunded_pence + p_amount <= amount_pence
  returning * into pay;
  if pay.id is null then return false; end if;
  update public.gift_vouchers set balance_pence = balance_pence + p_amount, status = case when status = 'refunded' then 'active' else status end where id = pay.voucher_id;
  return true;
end $$;

-- Our team refunds what's left on a voucher. Empties it first, so it can't be spent at the same moment. Returns the pence to refund.
create or replace function public.empty_voucher(p_voucher uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v public.gift_vouchers;
begin
  select * into v from public.gift_vouchers where id = p_voucher for update;
  if v.id is null or v.status <> 'active' or v.balance_pence = 0 then return 0; end if;
  update public.gift_vouchers set balance_pence = 0, refunded_pence = refunded_pence + v.balance_pence, status = 'refunded' where id = v.id;
  return v.balance_pence;
end $$;

revoke execute on function public.hold_voucher(uuid, uuid, text, int), public.release_voucher(uuid), public.return_to_voucher(uuid, int, int), public.empty_voucher(uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.hold_voucher(uuid, uuid, text, int), public.release_voucher(uuid), public.return_to_voucher(uuid, int, int), public.empty_voucher(uuid) to service_role;
  end if;
end $$;
