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

// The closed database (0018). First prove the holes were real, then that they're shut, and that uploads still follow the rules.
{
  const staff = "66666666-6666-6666-6666-666666666666", demo = "77777777-7777-7777-7777-777777777777";
  await db.exec("create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$; grant usage on schema storage, auth to anon, authenticated; grant all on storage.objects to authenticated; alter table storage.buckets add column if not exists file_size_limit bigint, add column if not exists allowed_mime_types text[];");
  await db.query("insert into auth.users values ($1,'admin2@x.test','{}'), ($2,'admin@demo.findyogaretreats.com','{}')", [staff, demo]);
  await db.query("update profiles set roles='{guest,admin}' where id in ($1,$2)", [staff, demo]);
  await db.exec("insert into storage.buckets (id, name, public) values ('magazine','magazine',true) on conflict (id) do nothing;");
  const [th] = await one("insert into threads (host_id, guest_id, retreat_id, subject) values ($1,$2,$3,'x') returning id", [d.host_id, guest, d.rid]);
  await db.query("insert into messages (thread_id, sender_id, body, blocked_content) values ($1,$2,'ring me on 07','true')", [th.id, guest]);
  const read = async (r, uid, sql, aal = "") => { await db.exec(`set role ${r}; select set_config('test.uid', '${uid}', false), set_config('test.jwt', '${JSON.stringify({ aal })}', false);`); try { return (await db.query(sql)).rows.length; } catch (e) { return e.message; } finally { await db.exec("reset role;"); } };
  const upload = (uid, bucket, name, aal) => read("authenticated", uid, `insert into storage.objects (bucket_id, name) values ('${bucket}', '${name}') returning 1`, aal).then((x) => x === 1 || !/row-level security|permission/.test(String(x)) ? x : "refused");
  const holes = { "a host reads a stopped message": [hostUser, "select body from messages where blocked_content"], "an example admin reads everyone's details": [demo, "select email from profiles"], "staff read bookings with only a password": [staff, "select id from bookings"] };
  for (const [what, [uid, sql]] of Object.entries(holes)) if (!((await read("authenticated", uid, sql, "aal1")) > 0)) throw new Error(`this check proves nothing: ${what} was already closed`);

  await db.exec(readFileSync(`${dir}/migrations/0018_closed_database.sql`, "utf8"));
  await db.exec(readFileSync(`${dir}/migrations/0018_closed_database.sql`, "utf8"));   // safe to run twice
  const tables = (await one("select c.relname n from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','v','m','p')")).map((x) => x.n);
  for (const r of ["anon", "authenticated"]) for (const t of tables) for (const sql of [`select * from ${t} limit 1`, `select 1 from ${t} limit 1`, `delete from ${t}`]) { const m = await read(r, staff, sql, "aal2"); if (!/permission denied|cannot delete from view/.test(String(m))) throw new Error(`${r} can still use ${t}: ${m}`); }
  for (const [what, [uid, sql]] of Object.entries(holes)) if (!/permission denied/.test(String(await read("authenticated", uid, sql, "aal2")))) throw new Error(`still open: ${what}`);
  for (const [t, c] of [["hosts", "name"], ["retreats", "title"], ["teachers", "display_name"], ["venues", "name"], ["schedules", "days"]]) if (!/permission denied/.test(String(await read("anon", guest, `select ${c} from ${t}`)))) throw new Error(`column ${t}.${c} still open`);
  await db.exec("create table public.later (id int);"); if (!/permission denied/.test(String(await read("anon", guest, "select * from later")))) throw new Error("a table added later must start closed");
  const eq = (a, b, what) => { if (a !== b) throw new Error(`${what}: expected ${b}, got ${a}`); };
  eq(await upload(staff, "magazine", "a.jpg", "aal1"), "refused", "staff upload with only a password");
  eq(await upload(staff, "magazine", "a.jpg", "aal2"), 1, "staff upload with the code");
  eq(await upload(demo, "magazine", "b.jpg", "aal2"), "refused", "an example admin's upload");
  eq(await upload(guest, "retreat-photos", `${guest}/a.jpg`, "aal1"), 1, "a host's own photo folder");
  eq(await upload(guest, "retreat-photos", `${hostUser}/a.jpg`, "aal1"), "refused", "someone else's photo folder");
  eq((await one("select count(*)::int n from profiles where email like '%@demo.findyogaretreats.com' and roles && array['moderator','admin']"))[0].n, 1, "the example admin keeps its role, and the checks above show it opens nothing");
  eq((await one("select allowed_mime_types::text m from storage.buckets where id='retreat-photos'"))[0].m, "{image/jpeg}", "photo types");
  console.log("the closed database holds");
}

// Saved searches (0019).
{
  const who = "88888888-8888-8888-8888-888888888888";
  await db.exec(readFileSync(`${dir}/migrations/0019_saved_searches.sql`, "utf8"));
  await db.exec(readFileSync(`${dir}/migrations/0019_saved_searches.sql`, "utf8"));
  await db.query("insert into auth.users values ($1,'watch@x.test','{}')", [who]);
  const add = (q) => db.query("insert into saved_searches (user_id, query) values ($1,$2)", [who, q]);
  await add({ q: "Bali", food: "Vegan" });
  for (const [q, why] of [[{ food: "Vegan", q: "Bali" }, /unique|duplicate/], [[1], /check/], [{ q: "x".repeat(2000) }, /check/]]) { try { await add(q); throw new Error("was accepted: " + JSON.stringify(q).slice(0, 40)); } catch (e) { if (!why.test(e.message)) throw e; } }
  for (const r of ["anon", "authenticated"]) { await db.exec(`set role ${r}`); try { await db.query("select * from saved_searches"); throw new Error(r + " can read saved searches"); } catch (e) { if (!/permission denied/.test(e.message)) throw e; } finally { await db.exec("reset role"); } }
  await db.query("delete from profiles where id=$1", [who]);
  if ((await one("select count(*)::int n from saved_searches"))[0].n) throw new Error("closing an account must remove its searches");
  console.log("saved searches hold");
}

// Gift vouchers (0020): money on a voucher can never be spent twice, lost or made up.
{
  for (let i = 0; i < 2; i++) await db.exec(readFileSync(`${dir}/migrations/0020_gift_vouchers.sql`, "utf8"));
  const bk = (await one("select id from bookings limit 1"))[0]?.id; if (!bk) throw new Error("no booking to test vouchers with");
  const v = (await one("insert into gift_vouchers (code, amount_pence, balance_pence, to_name, from_name, buyer_email) values ('ABCDEFGHJKMNPQRS', 10000, 10000, 'a', 'b', 'c@x.test') returning id"))[0].id;
  const left = async () => (await one(`select balance_pence b, status s from gift_vouchers where id='${v}'`))[0], is = async (b, s, what) => { const x = await left(); if (x.b !== b || x.s !== s) throw new Error(`voucher: ${what}: ${JSON.stringify(x)}`); };
  const hold = async (n) => (await one(`select hold_voucher('${v}','${bk}','deposit',${n}) p`))[0].p, no = async (f, re, what) => { try { await f(); } catch (e) { if (re.test(e.message)) return; throw e; } throw new Error("voucher: was accepted: " + what); };
  const yes = async (q) => (await one(`select ${q} ok`))[0].ok;
  const p1 = await hold(7000); await is(3000, "active", "money set aside"); await no(() => hold(3001), /voucher_changed/, "more than is left"); await no(() => hold(0), /voucher_amount/, "nothing"); await no(() => hold(-500), /voucher_amount/, "less than nothing");
  if (!(await yes(`release_voucher('${p1}')`)) || (await yes(`release_voucher('${p1}')`))) throw new Error("voucher: released twice"); await is(10000, "active", "put back once");
  const p2 = await hold(4000); await db.query("update payments set status='paid' where id=$1", [p2]); if (await yes(`release_voucher('${p2}')`)) throw new Error("voucher: a paid payment was released");
  if (!(await yes(`return_to_voucher('${p2}', 1500, 0)`)) || (await yes(`return_to_voucher('${p2}', 1500, 0)`)) || (await yes(`return_to_voucher('${p2}', 2501, 1500)`)) || (await yes(`return_to_voucher('${p2}', -100, 1500)`))) throw new Error("voucher: refund repeated or too big"); await is(7500, "active", "part refund");
  if ((await yes(`empty_voucher('${v}')`)) !== 7500 || (await yes(`empty_voucher('${v}')`)) !== 0) throw new Error("voucher: refunded twice"); await is(0, "refunded", "buyer refunded"); await no(() => hold(100), /voucher_changed/, "a refunded voucher");
  if (!(await yes(`return_to_voucher('${p2}', 2500, 1500)`))) throw new Error("voucher: late refund"); await is(2500, "active", "works again when a booking is refunded later");
  await db.query("update gift_vouchers set status='stopped' where id=$1", [v]); await no(() => hold(100), /voucher_changed/, "a stopped voucher");
  for (const r of ["anon", "authenticated"]) for (const q of ["select code from gift_vouchers", `select release_voucher('${p1}')`, `select empty_voucher('${v}')`, `select hold_voucher('${v}','${bk}','deposit',100)`, `select return_to_voucher('${p2}',1,0)`]) { await db.exec(`set role ${r}`); try { await db.query(q); throw new Error(`${r} can run: ${q}`); } catch (e) { if (!/permission denied/.test(e.message)) throw e; } finally { await db.exec("reset role"); } }
  await db.query("delete from payments where voucher_id=$1", [v]); await db.query("delete from gift_vouchers where id=$1", [v]);
  console.log("gift vouchers hold");
}
