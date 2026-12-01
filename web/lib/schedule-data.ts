import "server-only";
import { admin } from "./supabase/server";
import type { Schedule } from "./types";

export async function loadSchedule(dateId: string) {
  const db = admin();
  const { data: d } = await db.from("retreat_dates").select("start_date, end_date, retreat:retreats!inner(title, host_id, venue:venues(name, wifi, house_rules, timezone))").eq("id", dateId).maybeSingle();
  if (!d) return null;
  const r = d.retreat as unknown as { title: string; host_id: string; venue: { name: string; wifi: string | null; house_rules: string | null; timezone: string } | null };
  const { data: s } = await db.from("schedules").select("*").eq("retreat_date_id", dateId).maybeSingle<Schedule>();
  return { start: d.start_date as string, end: d.end_date as string, title: r.title, hostId: r.host_id, venue: r.venue, schedule: s };
}
