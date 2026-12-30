-- Other insurances a host may hold (travel, contents...), and the facts behind each document:
-- register and number, insurer, policy number, start date.
alter table public.verifications add column if not exists details jsonb not null default '{}';
alter table public.verifications drop constraint if exists verifications_type_check;
alter table public.verifications add constraint verifications_type_check
  check (type in ('id','bank','certificate','insurance','venue_call','other_insurance'));
