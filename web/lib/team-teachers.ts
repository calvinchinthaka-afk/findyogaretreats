import "server-only";
import { admin } from "./supabase/server";
import { onlyPublic } from "./teachers";

export type TeamTeacher = { id: string; slug: string; name: string; photo: string | null; place: string; mine: boolean; status: "accepted" | "invited" | null };
type Row = { id: string; slug: string; display_name: string; photo_url: string | null; location: string | null; country: string | null; host_id: string | null };
const COLS = "id, slug, display_name, photo_url, location, country, host_id";
const shape = (t: Row, hostId: string, status: TeamTeacher["status"]): TeamTeacher => ({ id: t.id, slug: t.slug, name: t.display_name, photo: t.photo_url, place: [t.location, t.country].filter(Boolean).join(", "), mine: t.host_id === hostId, status });

/** For the Team step: the host's own teachers, plus anyone else on this retreat or already asked to join it. */
export async function teachersForRetreat(retreatId: string, hostId: string): Promise<TeamTeacher[]> {
  const db = admin();
  const [{ data: mine }, { data: links }] = await Promise.all([
    db.from("teachers").select(COLS).eq("host_id", hostId).order("display_name"),
    db.from("retreat_teachers").select(`status, teacher:teachers(${COLS})`).eq("retreat_id", retreatId),
  ]);
  const linked = (links ?? []) as unknown as { status: "accepted" | "invited"; teacher: Row }[];
  const statusOf = new Map(linked.map((l) => [l.teacher.id, l.status]));
  return [...((mine ?? []) as Row[]).map((t) => shape(t, hostId, statusOf.get(t.id) ?? null)), ...linked.filter((l) => l.teacher.host_id !== hostId).map((l) => shape(l.teacher, hostId, l.status))];
}

/** Teachers with their own account and a public page, by name or page address. Only they can say yes to an invitation. */
export async function searchTeachers(q: string, hostId: string): Promise<TeamTeacher[]> {
  const slug = q.match(/\/teachers\/([a-z0-9-]+)/i)?.[1];
  const words = q.replace(/[%_,().:*\\"]/g, " ").trim();
  if (!slug && words.length < 2) return [];
  const base = admin().from("teachers").select(`${COLS}, is_sample`).not("user_id", "is", null).limit(20);
  const { data } = await (slug ? base.eq("slug", slug) : base.ilike("display_name", `%${words}%`));
  const list = ((data ?? []) as unknown as (Row & { is_sample: boolean })[]).filter((t) => t.host_id !== hostId);
  return (await onlyPublic(list)).slice(0, 6).map((t) => shape(t, hostId, null));
}

/** Invitations waiting for this teacher's answer. */
export async function invitationsFor(userId: string) {
  const { data } = await admin().from("retreat_teachers").select("retreat_id, teacher_id, retreat:retreats(title, slug, status, host:hosts(name, slug)), teacher:teachers!inner(user_id)").eq("teacher.user_id", userId).eq("status", "invited");
  return (data ?? []) as unknown as { retreat_id: string; teacher_id: string; retreat: { title: string; slug: string; status: string; host: { name: string; slug: string } } }[];
}
