-- Teacher pages: pictures and videos, each with a "show on my teacher page" tick.
-- The app reads this on the server, so it is not granted to the public key: pictures that aren't ticked stay private.
alter table public.teachers add column if not exists media jsonb not null default '{}';
