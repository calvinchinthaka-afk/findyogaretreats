// Runs scripts/demo.mjs against an in-memory Postgres with the real migrations and seed,
// twice (it must be safe to re-run), then checks the result.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fakeSupabase } from "./fake-supabase.mjs";
import { runDemo } from "../scripts/demo.mjs";

const dir = fileURLToPath(new URL("../supabase/", import.meta.url));
// Return dates as text, like Supabase does.
const pg = new PGlite({ parsers: { 1082: (v) => v, 1114: (v) => v, 1184: (v) => v } });
await pg.exec(`create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
create role authenticated; create role anon;`);
for (const f of ["migrations/0001_core.sql", "migrations/0002_later_phases.sql", "migrations/0003_magazine_community_merch.sql", "migrations/0004_magazine_issues.sql", "migrations/0005_teacher_directory.sql", "migrations/0007_review_items.sql", "migrations/0008_retreat_details_rooms.sql", "migrations/0010_private_columns_and_onboarding.sql", "migrations/0011_booking_options.sql", "migrations/0012_teacher_media.sql", "migrations/0013_safer_payments.sql", "migrations/0015_fuller_checks.sql", "migrations/0016_saving_linking.sql", "migrations/0017_activity_access.sql", "seed.sql"]) await pg.exec(readFileSync(dir + f, "utf8"));
const db = fakeSupabase(pg);
await runDemo(db, "demo-password-123");
await runDemo(db, "demo-password-123");
const q = async (sql) => (await pg.query(sql)).rows[0];
const checks = {
  users: await q("select count(*)::int n from auth.users"),
  hosts_with_login: await q("select count(*)::int n from hosts where user_id is not null and verification_status='verified'"),
  bookings: await q("select count(*)::int n from bookings"),
  payouts_released: await q("select count(*)::int n from payouts where status='released'"),
  payouts_scheduled: await q("select count(*)::int n from payouts where status='scheduled'"),
  reviews: await q("select count(*)::int n from reviews"),
  posts: await q("select count(*)::int n from community_posts"),
  articles: await q("select count(*)::int n from articles"),
  merch_live: await q("select count(*)::int n from merch_designs where status='live'"),
  admins: await q("select count(*)::int n from profiles where 'admin' = any(roles)"),
  magazine_pages: await q("select count(*)::int n from magazine_pages"),
  featured_hosts: await q("select count(*)::int n from magazine_featured_hosts"),
  teachers: await q("select count(*)::int n, count(*) filter (where featured)::int featured, count(*) filter (where exists (select 1 from retreat_teachers rt where rt.teacher_id = teachers.id))::int with_retreats from teachers"),
  soon_spots: await q("select d.spots_left, d.capacity from retreat_dates d join retreats r on r.id=d.retreat_id where r.title like '7-Day Jungle%' and d.start_date > current_date order by d.start_date limit 1"),
};
console.log(JSON.stringify(checks));
const ok = checks.users.n === 14 && checks.hosts_with_login.n === 3 && checks.bookings.n === 14 && checks.reviews.n === 4 && checks.articles.n === 5 && checks.admins.n === 1 && checks.magazine_pages.n === 10 && checks.featured_hosts.n === 2 && checks.teachers.n === 10 && checks.teachers.featured === 6 && checks.teachers.with_retreats === 10;
if (!ok) { console.error("Demo data check FAILED"); process.exit(1); }
console.log("demo data check passed");
