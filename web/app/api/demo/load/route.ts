import { admin } from "@/lib/supabase/server";
import { env, isConfigured } from "@/lib/env";
import { getViewer, isAdmin } from "@/lib/auth";
import seed from "@/supabase/seed-data.json";
import { runDemo } from "@/scripts/demo.mjs";

// DEMO DEPLOYMENTS ONLY (DEMO_LOGINS=true). Loads the 18 sample retreats and the demo accounts and
// activity. The first run is allowed on an empty database; after that only an admin can re-run it, because it
// makes example accounts with staff access.
export const maxDuration = 300;

const ORDER = ["hosts", "venues", "rooms", "retreats", "retreat_room_options", "retreat_dates"] as const;

export async function POST() {
  if (!env.demoLogins || !isConfigured.supabase()) return new Response("Not found", { status: 404 });
  const db = admin();
  const { count } = await db.from("profiles").select("id", { count: "exact", head: true });
  if (count !== 0 && !isAdmin(await getViewer())) return new Response("Sign in as an admin to reload the demo", { status: 403 });

  const data = seed as unknown as Record<(typeof ORDER)[number], Record<string, unknown>[]>;
  for (const table of ORDER) {
    const rows = data[table].map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)));
    // Sample rows only: existing demo hosts keep their logins and details.
    const { error } = await db.from(table).upsert(rows, { onConflict: "id", ignoreDuplicates: true, defaultToNull: false });
    if (error) return Response.json({ ok: false, table, error: error.message }, { status: 500 });
  }
  const lines: string[] = [];
  const log = console.log;
  console.log = (...a: unknown[]) => { lines.push(a.join(" ")); log(...a); };
  try {
    await runDemo(db, process.env.DEMO_PASSWORD || undefined);
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message, log: lines }, { status: 500 });
  } finally {
    console.log = log;
  }
  return Response.json({ ok: true, log: lines });
}
