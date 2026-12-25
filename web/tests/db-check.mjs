import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const dir = process.argv[2] ?? fileURLToPath(new URL("../supabase", import.meta.url));
const db = new PGlite(); process.on("unhandledRejection", e => { console.log("SQL ERROR:", e.message, "position", e.position); process.exit(1); });
const stub = `
create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
create role authenticated; create role anon; grant usage on schema auth to authenticated;
-- Supabase gives both API roles access to every new table by default; row-level security narrows it down.
grant usage on schema auth to anon; grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
`;
await db.exec(stub);
for (const f of ["migrations/0001_core.sql", "migrations/0002_later_phases.sql", "migrations/0003_magazine_community_merch.sql", "migrations/0004_magazine_issues.sql", "migrations/0005_teacher_directory.sql", "migrations/0007_review_items.sql", "migrations/0008_retreat_details_rooms.sql", "migrations/0010_private_columns_and_onboarding.sql", "seed.sql"]) {
  await db.exec(readFileSync(`${dir}/${f}`, "utf8"));
  console.log("ran", f);
}
const one = async (sql, p) => (await db.query(sql, p)).rows;
console.log(await one("select count(*) retreats, (select count(*) from retreat_dates) dates, (select min(spots_left) from retreat_dates) min_spots from retreats where status='live'"));
// Sign-up trigger
const guest = "11111111-1111-1111-1111-111111111111", hostUser = "22222222-2222-2222-2222-222222222222", other = "33333333-3333-3333-3333-333333333333";
await db.query("insert into auth.users values ($1,'g@x.test','{\"first_name\":\"Alex\",\"last_name\":\"Morgan\",\"country\":\"GB\",\"language\":\"de\"}'), ($2,'h@x.test','{\"full_name\":\"Sari Dewi\"}'), ($3,'o@x.test','{}')", [guest, hostUser, other]);
console.log(await one("select email, first_name, last_name, country_of_residence, preferred_language, roles from profiles order by email"));
// Give the sample host a login and book a date
const [d] = await one("select d.id, d.capacity, r.id rid, r.host_id from retreat_dates d join retreats r on r.id=d.retreat_id order by d.start_date limit 1");
await db.query("update hosts set user_id=$1 where id=$2", [hostUser, d.host_id]);
const book = (n, ref) => db.query("select create_booking($1::jsonb) id", [JSON.stringify({ ref, guest_id: guest, host_id: d.host_id, retreat_id: d.rid, retreat_date_id: d.id, guests_count: n, total_pence: 1000, deposit_pence: 200, balance_pence: 800, balance_rule: "30_days_before", commission_rate: 0.12, cancellation_policy: "moderate" })]);
const b1 = (await book(8, "FYR-A")).rows[0].id;
console.log("spots after 8 pending (capacity 12):", (await one("select spots_left from retreat_dates where id=$1", [d.id]))[0]);
try { await book(5, "FYR-B"); console.log("ERROR: overbooked"); } catch (e) { console.log("overbooking blocked:", e.message); }
await db.query("update bookings set status='expired' where id=$1", [b1]);
console.log("spots after expiry:", (await one("select spots_left from retreat_dates where id=$1", [d.id]))[0]);
await db.query("update bookings set status='confirmed' where id=$1", [b1]);
await db.query("insert into guest_private_details (user_id, phone, dietary_needs) values ($1, '+44 7000', 'vegan')", [guest]);
try { await db.query("insert into guest_private_details (user_id, health_notes) values ($1, 'asthma')", [other]); console.log("ERROR: health without consent"); } catch (e) { console.log("health notes need consent:", e.message.slice(0, 60)); }
await db.query("update retreat_dates set capacity = 15 where id=$1", [d.id]);
console.log("spots after capacity 15:", (await one("select spots_left from retreat_dates where id=$1", [d.id]))[0]);

// Private columns stay private, public ones still work, and the rules on other tables can still look retreats up.
const role = async (r, uid, sql) => { await db.exec(`set role ${r}; select set_config('test.uid', '${uid}', false);`); try { await db.query(sql); return "ok"; } catch (e) { return e.message; } finally { await db.exec("reset role;"); } };
const mustRead = ["select id, name, bio from hosts", "select title, details from retreats", "select name, region from venues", "select id from retreat_dates", "select id from retreat_room_options", "select display_name from teachers"];
const mustBlock = ["website", "risk_score", "stripe_account_id", "commission_rate", "review_note", "application"].map((c) => `select ${c} from hosts`)
  .concat("select wifi from venues", "select lat from venues", "select review_note from retreats", "select price_check_url from retreats", "select user_id from teachers", "select user_id from votes", "update profiles set email='x@x.test'");
for (const r of ["anon", "authenticated"]) {
  for (const q of mustRead) { const m = await role(r, guest, q); if (m !== "ok") throw new Error(`${r} should be able to run "${q}": ${m}`); }
  for (const q of mustBlock) { const m = await role(r, guest, q); if (!/permission denied/.test(m)) throw new Error(`${r} must not run "${q}": ${m}`); }
}
for (const q of [`select id from hosts where user_id='${hostUser}'`, "select id from rooms", "select id from retreat_versions", "select id from schedules"]) { const m = await role("authenticated", hostUser, q); if (m !== "ok") throw new Error(`host should be able to run "${q}": ${m}`); }
console.log("private columns blocked, public columns readable");

// RLS as signed-in users
await db.exec("grant usage on schema public to authenticated; grant select, update on all tables in schema public to authenticated; grant execute on all functions in schema public to authenticated;");
const as = async (uid, sql, p) => { await db.exec(`set role authenticated; select set_config('test.uid', '${uid}', false);`); try { return (await db.query(sql, p)).rows; } finally { await db.exec("reset role;"); } };
console.log("host sees guest details:", await as(hostUser, "select phone, dietary_needs from guest_private_details"));
console.log("other user sees guest details:", await as(other, "select phone from guest_private_details"));
console.log("host sees guest profile:", (await as(hostUser, "select first_name from profiles where id=$1", [guest])).length);
// 30-day window: move retreat into the past
await db.query("update retreat_dates set start_date=current_date-50, end_date=current_date-40 where id=$1", [d.id]);
console.log("host after window closed:", await as(hostUser, "select phone from guest_private_details"));
// role escalation
try { await as(guest, "update profiles set roles = '{admin}' where id = auth.uid()"); console.log("roles now:", (await one("select roles from profiles where id=$1", [guest]))[0]); } catch (e) { console.log("role escalation blocked:", e.message.slice(0, 70)); }
console.log("public sees draft retreats:", (await as(other, "select count(*) from retreats where status<>'live'"))[0]);
