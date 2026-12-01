import { env } from "@/lib/env";
import { dailyHousekeeping, releaseDuePayments } from "@/lib/bookings";

// Vercel calls this every morning (see vercel.json) with "Authorization: Bearer $CRON_SECRET".
export const maxDuration = 300;

export async function GET(req: Request) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const house = await dailyHousekeeping();
  const release = await releaseDuePayments();
  return Response.json({ ...house, ...release });
}
