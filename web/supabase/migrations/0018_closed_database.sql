-- The website's own server does all the reading and writing, using its own key. Nobody's browser needs to
-- read or write these tables, so nobody's sign-in can. Before this, someone who knew how could ask the
-- database directly and see things the pages hide: a message we had stopped, a host's private note about
-- a guest, or an unpublished schedule.

-- 1. Close every table to browsers, now and for tables added later. The row rules stay on as a second lock.
revoke all on all tables in schema public from anon, authenticated;
-- Column grants given one at a time (0010, 0013) go too.
do $$ declare t record; begin
  for t in select c.oid::regclass as name, string_agg(quote_ident(a.attname), ', ') as cols
    from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p') group by c.oid
  loop execute format('revoke select (%1$s), insert (%1$s), update (%1$s), references (%1$s) on %2$s from anon, authenticated', t.cols, t.name); end loop;
end $$;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- 2. Staff powers in the database also need the code from their phone, and never belong to an example account.
--    These still guard uploads to the magazine and the private documents folder.
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
    and exists (select 1 from public.profiles where id = (select auth.uid()) and email not like '%@demo.findyogaretreats.com' and 'admin' = any(roles))
$$;
create or replace function public.staff_can(p_area text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
    and exists (select 1 from public.profiles where id = (select auth.uid()) and email not like '%@demo.findyogaretreats.com'
      and ('admin' = any(roles) or ('moderator' = any(roles) and p_area = any(staff_areas))))
$$;

-- 3. Example staff accounts keep their roles, so they can be used for demos on a private copy. Step 2 means those roles open nothing here.

-- 4. Photos reach us already shrunk and with their hidden details removed, as JPEGs well under 3 MB.
--    Anything else didn't come through our own upload button.
update storage.buckets set file_size_limit = 3145728, allowed_mime_types = array['image/jpeg']
  where id in ('retreat-photos', 'profile-photos');
