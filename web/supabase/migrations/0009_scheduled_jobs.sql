-- Scheduled jobs with Supabase pg_cron. Every hour, Postgres calls the site's job
-- endpoint, which releases payouts, sends due emails and tidies expired checkouts.
--
-- BEFORE RUNNING: replace the two values below, or store them in Supabase Vault
-- (Project → Vault) as 'site_url' and 'cron_secret' and leave this file as it is.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://findyogaretreats.com', 'site_url')
where not exists (select 1 from vault.secrets where name = 'site_url');
select vault.create_secret('REPLACE-WITH-YOUR-CRON_SECRET', 'cron_secret')
where not exists (select 1 from vault.secrets where name = 'cron_secret');

select cron.schedule('fyr-hourly-jobs', '7 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'site_url') || '/api/cron/run',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$$);
