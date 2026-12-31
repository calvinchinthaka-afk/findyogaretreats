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
for (const f of ["migrations/0001_core.sql", "migrations/0002_later_phases.sql", "migrations/0003_magazine_community_merch.sql", "migrations/0004_magazine_issues.sql", "migrations/0005_teacher_directory.sql", "migrations/0007_review_items.sql", "migrations/0008_retreat_details_rooms.sql", "migrations/0010_private_columns_and_onboarding.sql", "migrations/0011_booking_options.sql", "migrations/0012_teacher_media.sql", "migrations/0013_safer_payments.sql", "migrations/0015_fuller_checks.sql", "migrations/0016_saving_linking.sql", "migrations/0017_activity_access.sql", "seed.sql"]) {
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
  .concat("select wifi from venues", "select lat from venues", "select review_note from retreats", "select price_check_url from retreats", "select booking_options from retreats", "select user_id from teachers", "select user_id from votes", "update profiles set email='x@x.test'");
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

// Booking options: rooms, open-all-year stays, last day to book, early bird checks and moving a booking.
{
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
  const fails = async (fn, re, what) => { try { await fn(); } catch (e) { if (re.test(e.message)) return; throw new Error(`${what}: ${e.message}`); } throw new Error(`${what}: should have failed`); };
  const date = async (from, len, cap, source, extra = "") => (await one(`insert into retreat_dates (retreat_id, start_date, end_date, capacity, price_pp_pence, deposit_pp_pence, source ${extra && ", " + extra.split("=")[0]}) values ($1, current_date + $2::int, current_date + $2::int + $3::int, $4, 100000, 20000, $5 ${extra && ", " + extra.split("=")[1]}) returning id, spots_left`, [d.rid, from, len, cap, source]))[0];
  const spots = async (id) => (await one("select spots_left from retreat_dates where id=$1", [id]))[0].spots_left;
  let n = 0;
  const bk = async (dateId, guests, more = {}) => (await one("select create_booking($1::jsonb) id", [JSON.stringify({ ref: `FYR-T${++n}`, guest_id: guest, host_id: d.host_id, retreat_id: d.rid, retreat_date_id: dateId, guests_count: guests, total_pence: 1000, deposit_pence: 200, balance_pence: 800, balance_rule: "30_days_before", commission_rate: 0.12, cancellation_policy: "moderate", ...more })]))[0].id;
  const room = async (kind, sleeps, qty) => (await one("insert into retreat_room_options (retreat_id, name, kind, sleeps, quantity) values ($1, $2, $2, $3, $4) returning id", [d.rid, kind, sleeps, qty]))[0].id;

  const dbl = await room("private", 2, 2), dorm = await room("dorm", 6, 3);
  const a = await date(100, 6, 10, "host");
  await bk(a.id, 3, { room_option_id: dbl, extras: [{ id: "abc123", name: "Pickup", qty: 1, unit_pence: 3000 }], extras_pence: 3000 });
  eq((await one("select rooms_left from rooms_left($1) where date_id=$2 and option_id=$3", [d.rid, a.id, dbl]))[0].rooms_left, 0, "three people need two doubles");
  await fails(() => bk(a.id, 1, { room_option_id: dbl }), /not_enough_rooms/, "third double");
  await bk(a.id, 3, { room_option_id: dorm });
  await fails(() => bk(a.id, 1, { room_option_id: dorm }), /not_enough_rooms/, "fourth dorm bed");
  eq(await spots(a.id), 4, "places left on the set date");

  // Open stays: 4 places. A stay from day 200 to 206 and one from 203 to 209 share nights.
  const o1 = await date(200, 6, 4, "open"), o2 = await date(203, 6, 4, "open"), o3 = await date(206, 6, 4, "open"), o4 = await date(212, 6, 4, "open");
  const first = await bk(o1.id, 3);
  eq([await spots(o1.id), await spots(o2.id), await spots(o3.id)], [1, 1, 4], "overlapping stays share places, the leaving day is free");
  await fails(() => bk(o2.id, 2), /not_enough_places/, "overlapping stay is full");
  await bk(o3.id, 2);
  eq([await spots(o1.id), await spots(o2.id)], [1, 1], "the busiest night counts, not the sum");
  await fails(() => bk(o1.id, 1, { extra_nights: 20, guests_count: 1 }).then(() => bk(o3.id, 2)), /not_enough_places/, "extra nights use places");
  await db.query("update bookings set status='cancelled' where id=$1", [first]);
  eq(await spots(o1.id), 3, "cancelling frees places (only the guest with extra nights is left)");
  await fails(() => date(200, 6, 4, "open"), /unique|duplicate/, "one open stay per start day");

  await fails(() => date(120, 6, 4, "host", "book_by=current_date - 1").then((x) => bk(x.id, 1)), /date_unavailable/, "after the last day to book");
  await fails(() => date(120, 6, 4, "host", "early_price_pp_pence=90000"), /retreat_dates_early/, "early price needs an end day");

  const from = await date(300, 6, 5, "host"), to = await date(320, 6, 5, "host"), full = await date(340, 6, 1, "host");
  const m = await bk(from.id, 2);
  const move = (dateId) => db.query("select move_booking($1, $2, (current_date + 290)::date)", [m, dateId]);
  await fails(() => move(to.id), /cannot_move/, "unpaid booking can't move");
  await db.query("update bookings set status='confirmed' where id=$1", [m]);
  await fails(() => move(full.id), /not_enough_places/, "no room on the new date");
  await move(to.id);
  eq([await spots(from.id), await spots(to.id)], [5, 3], "places follow the booking");
  await fails(() => move(from.id), /cannot_move/, "only one move");
  for (const f of ["create_booking('{}'::jsonb)", "move_booking(gen_random_uuid(), gen_random_uuid(), null)", "rooms_left(gen_random_uuid())"]) {
    await db.exec("revoke execute on all functions in schema public from authenticated;");
    const msg = await role("anon", other, `select ${f}`);
    if (!/permission denied/.test(msg)) throw new Error(`anon must not run ${f}: ${msg}`);
  }
  console.log("booking options: rooms, open stays, early bird, last day and moves all hold");
}

// Staff access levels and the activity log.
{
  const staff = "44444444-4444-4444-4444-444444444444", boss = "55555555-5555-5555-5555-555555555555";
  await db.query("insert into auth.users values ($1,'s@x.test','{}'), ($2,'b@x.test','{}')", [staff, boss]);
  await db.query("update profiles set roles='{guest,moderator}', staff_areas='{magazine}' where id=$1", [staff]);
  await db.query("update profiles set roles='{guest,admin}' where id=$1", [boss]);
  await db.exec("grant execute on all functions in schema public to authenticated;");
  await db.query("insert into verifications (host_id, type, status) values ($1,'certificate','pending')", [d.host_id]);
  await db.query("insert into magazine_issues (number, slug, title) values (99, 'draft-99', 'Draft')");
  const see = async (uid, what) => (await as(uid, `select count(*)::int n from ${what}`))[0].n;
  const expect = async (areas, want) => {
    await db.query("update profiles set staff_areas=$2 where id=$1", [staff, areas]);
    for (const [what, yes] of Object.entries(want)) { const n = await see(staff, what); if (n > 0 !== yes) throw new Error(`staff with ${areas}: ${what} gave ${n}`); }
  };
  const drafts = "magazine_issues where status='draft'";
  await expect("{magazine}", { bookings: false, guest_private_details: false, verifications: false, [drafts]: true });
  await expect("{bookings}", { bookings: true, guest_private_details: true, verifications: false, [drafts]: false });
  await expect("{hosts}", { bookings: false, guest_private_details: false, verifications: true, [drafts]: false });
  await expect("{}", { bookings: false, guest_private_details: false, verifications: false, [drafts]: false });
  for (const t of ["bookings", "verifications", drafts]) if (!(await see(boss, t))) throw new Error(`an admin should see ${t}`);
  // Ticks without the moderator role open nothing.
  await db.query("update profiles set roles='{guest}', staff_areas='{bookings,hosts}' where id=$1", [staff]);
  if (await see(staff, "verifications")) throw new Error("areas without the role must open nothing");
  try { await db.query("update profiles set staff_areas='{money}' where id=$1", [staff]); throw new Error("unknown area was accepted"); } catch (e) { if (!/staff_areas_check/.test(e.message)) throw e; }

  await db.query("insert into moderation_log (entity, entity_id, moderator_id, actor_role, host_id, action) values ('host', $1, $2, 'admin', $1, 'update')", [d.host_id, boss]);
  await db.query("insert into moderation_log (entity, moderator_id, actor_role, action) values ('article', $1, 'admin', 'save')", [boss]);
  for (const uid of [boss, staff, hostUser]) if (await see(uid, "moderation_log")) throw new Error("nobody may read the activity log directly");
  await db.query("delete from profiles where id=$1", [boss]);
  const left = await one("select count(*)::int n, count(moderator_id)::int named from moderation_log where action in ('update','save')");
  if (left[0].n !== 2 || left[0].named !== 0) throw new Error("closing an account must keep the record and drop the name: " + JSON.stringify(left));
  console.log("staff levels and the activity log hold");
}
