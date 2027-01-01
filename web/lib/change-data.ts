import "server-only";
import { cache } from "react";
import { admin } from "./supabase/server";
import type { ActivityRow } from "./activity-data";
import { waitingChanges } from "./change-check.ts";

/** Changes by hosts and teachers that no moderator has looked at yet, by host, newest first. */
export const changesToCheck = cache(async (): Promise<Map<string, ActivityRow[]>> => {
  const db = admin();
  const [rows, marks] = await Promise.all([
    db.from("moderation_log").select("*, person:profiles!moderation_log_moderator_id_fkey(first_name, last_name, email), host:hosts!moderation_log_host_id_fkey(id, name, trust_status)")
      .in("actor_role", ["host", "teacher"]).not("host_id", "is", null).order("last_at", { ascending: false }).limit(1000),
    db.from("moderation_log").select("host_id, last_at").eq("entity", "host").eq("action", "changes_checked").order("last_at", { ascending: false }).limit(1000),
  ]);
  for (const x of [rows, marks]) if (x.error) console.error("[changes]", x.error.message);
  return waitingChanges((rows.data ?? []) as unknown as ActivityRow[], marks.data ?? []);
});
export const changesWaiting = async () => [...(await changesToCheck()).values()].reduce((n, x) => n + x.length, 0);
