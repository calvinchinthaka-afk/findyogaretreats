import { env, isConfigured } from "@/lib/env";
import { admin } from "@/lib/supabase/server";
import { extendOpenCalendars } from "@/lib/open-calendar";
import { expireInsurance } from "@/lib/verification";
import { forgetOldActivity } from "@/lib/record";
import { expireStaleCheckouts, releaseDuePayouts, runEmailJobs } from "@/lib/bookings";

// Called every hour by Supabase pg_cron (see supabase/migrations/0009_scheduled_jobs.sql)
// with "Authorization: Bearer $CRON_SECRET".
export const maxDuration = 300;

// The secret is CRON_SECRET if set, otherwise the one generated in Supabase Vault by
// migration 0009 (read with the service key), so nobody has to copy it anywhere.
let vaultSecret: string | null = null;
async function secret(): Promise<string> {
  if (env.cronSecret) return env.cronSecret;
  if (vaultSecret === null && isConfigured.supabase()) {
    const { data } = await admin().rpc("get_cron_secret");
    vaultSecret = typeof data === "string" ? data : "";
  }
  return vaultSecret ?? "";
}

async function run(req: Request) {
  const s = await secret();
  if (!s || req.headers.get("authorization") !== `Bearer ${s}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  // One job failing never stops the others.
  const failed: string[] = [];
  const job = <T,>(name: string, go: () => Promise<T>) => go().catch((e) => { console.error("[cron]", name, e); failed.push(name); return null; });
  const expired = await job("checkouts", expireStaleCheckouts);
  const emails = await job("emails", runEmailJobs);
  const payouts = await job("payouts", releaseDuePayouts);
  const calendars = await job("calendars", extendOpenCalendars);
  const insurance = await job("insurance", expireInsurance);
  const forgotten = await job("activity log", forgetOldActivity);
  return Response.json({ expired, emails, calendars, insurance, forgotten, ...payouts, failed }, { status: failed.length ? 500 : 200 });
}

export const POST = run;
export const GET = run;
