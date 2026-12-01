import { env } from "@/lib/env";
import { expireStaleCheckouts, releaseDuePayouts, runEmailJobs } from "@/lib/bookings";

// Called every hour by Supabase pg_cron (see supabase/migrations/0003_scheduled_jobs.sql)
// with "Authorization: Bearer $CRON_SECRET".
export const maxDuration = 300;

async function run(req: Request) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const expired = await expireStaleCheckouts();
  const emails = await runEmailJobs();
  const payouts = await releaseDuePayouts();
  return Response.json({ expired, emails, ...payouts });
}

export const POST = run;
export const GET = run;
