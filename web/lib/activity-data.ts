import "server-only";
import { admin } from "./supabase/server";
import { isAdmin, staffCan, type Viewer } from "./auth";
import type { LogRow } from "./activity.ts";

export type ActivityRow = LogRow & {
  person: { first_name: string | null; last_name: string | null; email: string } | null;
  host: { id: string; name: string; trust_status?: string } | null;
};
export type ActivityFilter = {
  /** Everyone of one kind. */
  who?: "staff" | "hosts";
  /** One member of staff, by account. */
  staff?: string;
  /** One host: what they did, and (for admins) what staff did about them. */
  host?: string;
  /** One item, such as a retreat. */
  item?: string;
  from?: string; to?: string;
};

/**
 * Reads the activity log for a member of staff.
 * Admins can see everyone. A moderator sees their own actions, what hosts did if they look after hosts,
 * and the history of an item they can already open.
 */
export async function findActivity(v: Viewer, f: ActivityFilter, page: { size: number; at?: number }): Promise<{ rows: ActivityRow[]; total: number }> {
  let q = admin().from("moderation_log")
    .select("*, person:profiles!moderation_log_moderator_id_fkey(first_name, last_name, email), host:hosts!moderation_log_host_id_fkey(id, name)", { count: "exact" })
    .not("actor_role", "is", null);
  const HOSTS = ["host", "teacher"], STAFF = ["admin", "moderator"];
  if (f.item) q = q.eq("entity_id", f.item);
  else if (!isAdmin(v)) q = f.host && staffCan(v, "hosts") ? q.eq("host_id", f.host).in("actor_role", HOSTS) : q.eq("moderator_id", v.id).in("actor_role", STAFF);
  else if (f.host) q = q.eq("host_id", f.host);
  else if (f.staff) q = q.eq("moderator_id", f.staff).in("actor_role", STAFF);
  else if (f.who) q = q.in("actor_role", f.who === "staff" ? STAFF : HOSTS);
  if (f.from) q = q.gte("last_at", f.from);
  if (f.to) q = q.lt("last_at", f.to);
  const start = (page.at ?? 0) * page.size;
  const { data, count, error } = await q.order("last_at", { ascending: false }).order("id").range(start, start + page.size - 1);
  if (error) { console.error("[activity]", error.message); return { rows: [], total: 0 }; }
  return { rows: (data ?? []) as unknown as ActivityRow[], total: count ?? 0 };
}
