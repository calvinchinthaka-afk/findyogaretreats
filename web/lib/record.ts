import "server-only";
import { admin } from "./supabase/server";
import { isAdmin, type Viewer } from "./auth";
import { KEEP_MONTHS, mergeChanges, type ActorRole, type Change } from "./activity.ts";

type Entry = {
  entity: string; id?: string | null; action: string;
  /** The name people know it by, e.g. the retreat's title or a booking reference. Never a guest's details. */
  label?: string | null;
  hostId?: string | null; link?: string; note?: string | null; changes?: Change[];
  /** Saves that come in quick succession (autosave) are kept as one line. */
  merge?: boolean;
};
const MERGE_MINUTES = 30;

/** Writes one line of the activity log. A problem here is reported, but never undoes what the person just saved. */
async function record(actorId: string, role: ActorRole, e: Entry): Promise<void> {
  try {
    const db = admin(), now = new Date().toISOString(), id = e.id || null, changes = e.changes ?? [];
    if (e.merge && id) {
      const { data: last } = await db.from("moderation_log").select("id, moderator_id, action, changes, last_at").eq("entity", e.entity).eq("entity_id", id).order("last_at", { ascending: false }).limit(1).maybeSingle();
      if (last && last.moderator_id === actorId && last.action === e.action && Date.parse(last.last_at) > Date.now() - MERGE_MINUTES * 60_000) {
        const { error } = await db.from("moderation_log").update({ changes: mergeChanges(last.changes as Change[], changes), last_at: now, ...(e.label ? { label: e.label.slice(0, 200) } : {}) }).eq("id", last.id);
        if (!error) return;
      }
    }
    const { error } = await db.from("moderation_log").insert({
      entity: e.entity, entity_id: id, moderator_id: actorId, actor_role: role, action: e.action, label: e.label?.slice(0, 200) || null,
      host_id: e.hostId || null, link: e.link ?? null, note: e.note?.slice(0, 2000) || null, changes, created_at: now, last_at: now,
    });
    if (error) console.error("[activity]", e.entity, e.action, error.message);
  } catch (err) { console.error("[activity]", e.entity, e.action, err); }
}

/** Something a member of staff did. */
export const staffDid = (v: Viewer, e: Entry) => record(v.id, isAdmin(v) ? "admin" : "moderator", e);
/** Something a host did to their own account, listings or bookings. */
export const hostDid = (v: { id: string; host: { id: string; name: string } }, e: Entry) => record(v.id, "host", { hostId: v.host.id, ...e });
/** A teacher answering a host's invitation. */
export const teacherDid = (v: Viewer, e: Entry) => record(v.id, "teacher", e);

/** Runs every hour: the log is only kept for as long as the privacy policy says. */
export async function forgetOldActivity(): Promise<number> {
  const before = new Date(); before.setUTCMonth(before.getUTCMonth() - KEEP_MONTHS);
  const { data, error } = await admin().from("moderation_log").delete().lt("last_at", before.toISOString()).select("id");
  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}
