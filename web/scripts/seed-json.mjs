#!/usr/bin/env node
// Turns supabase/seed.sql (the 18 sample retreats) into supabase/seed-data.json, which the
// demo loader (/api/demo/load) inserts with the service key. Run after make_seed.py.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../supabase/", import.meta.url));
const pg = new PGlite({ parsers: { 1082: (v) => v, 1114: (v) => v, 1184: (v) => v } });
await pg.exec(`create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
create role authenticated; create role anon;`);
for (const f of ["migrations/0001_core.sql", "migrations/0002_later_phases.sql", "migrations/0003_magazine_community_merch.sql", "migrations/0004_magazine_issues.sql", "seed.sql"]) await pg.exec(readFileSync(dir + f, "utf8"));
const out = {};
for (const t of ["hosts", "venues", "rooms", "retreats", "retreat_room_options", "retreat_dates"]) {
  out[t] = (await pg.query(`select * from public.${t}`)).rows.map((r) => (t === "retreat_dates" ? { ...r, spots_left: undefined } : r));
}
writeFileSync(dir + "seed-data.json", JSON.stringify(out));
console.error(`Wrote supabase/seed-data.json: ${Object.entries(out).map(([k, v]) => `${v.length} ${k}`).join(", ")}`);
