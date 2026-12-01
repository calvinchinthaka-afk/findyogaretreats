-- Scheduled jobs with Supabase pg_cron. Every hour, Postgres calls the site's job endpoint,
-- which releases payouts, sends due emails and tidies expired checkouts.
--
-- The cron secret is generated here, inside the database (Supabase Vault). The app reads it
-- with get_cron_secret(), so it never has to be copied. Before running, replace the site address.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'cron_secret')
where not exists (select 1 from vault.secrets where name = 'cron_secret');

select vault.create_secret('https://findyogaretreats.vercel.app', 'site_url')
where not exists (select 1 from vault.secrets where name = 'site_url');

-- Only the server (service key) can read the secret.
create or replace function public.get_cron_secret() returns text
language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'
$$;
revoke execute on function public.get_cron_secret() from public, anon, authenticated;
grant execute on function public.get_cron_secret() to service_role;

select cron.schedule('fyr-hourly-jobs', '7 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'site_url') || '/api/cron/run',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$$);
