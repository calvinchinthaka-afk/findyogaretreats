#!/usr/bin/env node
// Command line: npm run demo  (reads .env.local; see scripts/demo.mjs for what it creates).
// On a deployed demo site you can instead POST /api/demo/load (DEMO_LOGINS=true).
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { runDemo } from "./demo.mjs";

for (const f of [".env.local", ".env"]) if (existsSync(f)) for (const line of readFileSync(f, "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, DEMO_PASSWORD: password } = process.env;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local (DEMO_PASSWORD is optional)");
  process.exit(1);
}
await runDemo(createClient(url, key, { auth: { persistSession: false } }), password);
