import "server-only";
import { cache } from "react";
import { admin } from "./supabase/server";
import type { ScanFlag } from "./scan.ts";

export type Flagged = { id: string; thread_id: string; sender_id: string; body: string; blocked_content: boolean; scan_result: ScanFlag[]; created_at: string;
  thread: { subject: string; guest_id: string; host: { id: string; name: string; user_id: string | null } } };

/** Messages that were stopped, or that suggest booking around the site, and that no moderator has checked yet. Newest first. */
export const flaggedMessages = cache(async (): Promise<Flagged[]> => {
  const db = admin();
  const { data, error } = await db.from("messages").select("id, thread_id, sender_id, body, blocked_content, scan_result, created_at, thread:threads!inner(subject, guest_id, host:hosts(id, name, user_id))")
    .not("scan_result", "is", null).order("created_at", { ascending: false }).limit(300);
  if (error) console.error("[flagged]", error.message);
  const list = ((data ?? []) as unknown as Flagged[]).filter((m) => m.blocked_content || m.scan_result?.some((f) => f.kind === "bypass"));
  const ids = list.map((m) => m.id), groups = Array.from({ length: Math.ceil(ids.length / 150) }, (_, i) => ids.slice(i * 150, i * 150 + 150));
  const logs = await Promise.all(groups.map((some) => db.from("moderation_log").select("entity_id").eq("entity", "message").in("entity_id", some)));
  const done = new Set(logs.flatMap((x) => (x.data ?? []).map((l) => l.entity_id as string)));
  return list.filter((m) => !done.has(m.id));
});
