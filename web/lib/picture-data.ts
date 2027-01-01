import "server-only";
import { cache } from "react";
import { admin } from "./supabase/server";
import { pictureId, picturesIn } from "./picture-check.ts";

export const KINDS = { teacher: "Teacher page", host: "Host profile", room: "Room photos", guest: "Guest profile" } as const;
export type Kind = keyof typeof KINDS;
type Trust = { trust_status: string } | null;
export type PictureOwner = { kind: Kind; id: string; name: string; link: string; hostId: string | null; pictures: { id: string; url: string }[] };

/** Pictures on public pages that no moderator has passed yet. Listing photos aren't here: they are checked with the listing. Trusted hosts and our own examples are left out. */
export const picturesToCheck = cache(async (): Promise<PictureOwner[]> => {
  const db = admin();
  const [t, h, r, g] = await Promise.all([
    db.from("teachers").select("id, slug, display_name, host_id, photo_url, media, host:hosts(trust_status)").eq("is_sample", false).order("created_at", { ascending: false }).limit(1000),
    db.from("hosts").select("id, slug, name, photo_url, trust_status").not("photo_url", "is", null).eq("is_sample", false).order("created_at", { ascending: false }).limit(1000),
    db.from("retreat_room_options").select("id, name, photos, retreat:retreats!inner(slug, title, host_id, status, host:hosts(trust_status))").eq("active", true).eq("retreat.is_sample", false).in("retreat.status", ["live", "in_review"]).limit(1000),
    db.from("profiles").select("id, photo_url, visibility").not("photo_url", "is", null).limit(1000),
  ]);
  for (const x of [t, h, r, g]) if (x.error) console.error("[pictures]", x.error.message);
  const own = (kind: Kind, id: string, name: string, link: string, hostId: string | null, row: Parameters<typeof picturesIn>[0]): PictureOwner =>
    ({ kind, id, name, link, hostId, pictures: picturesIn(row).flatMap((url) => { const p = pictureId(url); return p ? [{ id: p, url }] : []; }) });
  type Room = { id: string; name: string; photos: string[] | null; retreat: { slug: string; title: string; host_id: string; host: Trust } };
  type TeacherRow = { id: string; slug: string; display_name: string; host_id: string | null; photo_url: string | null; media: { photos: { url: string; show: boolean }[] } | null; host: Trust };
  const trusted = (x: Trust) => x?.trust_status === "trusted";
  const all = [
    ...((t.data ?? []) as unknown as TeacherRow[]).filter((x) => !trusted(x.host)).map((x) => own("teacher", x.id, x.display_name, `/teachers/${x.slug}`, x.host_id, x)),
    ...(h.data ?? []).filter((x) => !trusted(x)).map((x) => own("host", x.id, x.name, `/hosts/${x.slug}`, x.id, x)),
    ...((r.data ?? []) as unknown as Room[]).filter((x) => !trusted(x.retreat.host)).map((x) => own("room", x.id, `${x.retreat.title}: ${x.name}`, `/retreats/${x.retreat.slug}`, x.retreat.host_id, { photos: x.photos })),
    // Only the photos guests chose to show everyone. The log never holds a guest's name.
    ...(g.data ?? []).filter((x) => x.visibility?.profile && x.visibility?.photo).map((x) => own("guest", x.id, "a guest", `/guests/${x.id}`, null, { photo_url: x.photo_url })),
  ].filter((x) => x.pictures.length);
  // Each pass is one line in the activity log, which is kept for a year. After that a picture comes round again.
  const ids = [...new Set(all.flatMap((x) => x.pictures.map((p) => p.id)))], groups = Array.from({ length: Math.ceil(ids.length / 150) }, (_, i) => ids.slice(i * 150, i * 150 + 150));
  const logs = await Promise.all(groups.map((some) => db.from("moderation_log").select("entity_id").eq("entity", "picture").eq("action", "pass").in("entity_id", some)));
  const passed = new Set(logs.flatMap((x) => (x.data ?? []).map((l) => l.entity_id as string)));
  return all.map((x) => ({ ...x, pictures: x.pictures.filter((p) => !passed.has(p.id)) })).filter((x) => x.pictures.length);
});
export const picturesWaiting = async () => (await picturesToCheck()).reduce((n, x) => n + x.pictures.length, 0);
