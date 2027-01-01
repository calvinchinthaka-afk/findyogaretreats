"use server";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { requireArea } from "@/lib/auth";
import { staffDid } from "@/lib/record";
import { notify } from "@/lib/emails";
import { p } from "@/lib/email";
import { esc } from "@/lib/format";
import { PICTURE_RULE } from "@/lib/picture.ts";
import { PICTURE_REASONS } from "@/lib/moderator-rules.ts";
import { withoutPicture } from "@/lib/picture-check.ts";
import { picturesToCheck, type Kind, type PictureOwner } from "@/lib/picture-data";
import { ownCase } from "@/lib/staff.ts";

const ROWS: Record<Kind, { table: string; cols: string }> = {
  teacher: { table: "teachers", cols: "photo_url, media" }, host: { table: "hosts", cols: "photo_url" },
  room: { table: "retreat_room_options", cols: "photos" }, guest: { table: "profiles", cols: "photo_url" },
};

/** Who to tell, and where they can add another picture. */
async function ownerOf(o: PictureOwner): Promise<{ userId: string | null; email: string | null; path: string }> {
  const db = admin();
  let userId: string | null = o.kind === "guest" ? o.id : null, path = o.kind === "guest" ? "/account/profile" : "/host/profile";
  if (o.kind === "teacher") {
    const { data } = await db.from("teachers").select("user_id").eq("id", o.id).maybeSingle<{ user_id: string | null }>();
    userId = data?.user_id ?? null;
    if (!userId) path = `/host/teachers?edit=${o.id}`;
  }
  if (o.kind === "room") path = "/host/retreats";
  if (!userId && o.hostId) userId = (await db.from("hosts").select("user_id").eq("id", o.hostId).maybeSingle<{ user_id: string | null }>()).data?.user_id ?? null;
  const { data } = userId ? await db.from("profiles").select("email").eq("id", userId).maybeSingle<{ email: string }>() : { data: null };
  return { userId, email: data?.email ?? null, path };
}

/** One page's pictures: the ticked ones come down, the rest are passed. */
export async function checkPictures(f: FormData) {
  const v = await requireArea("hosts");
  const kind = String(f.get("kind")), id = String(f.get("id"));
  const seen = new Set(f.getAll("seen").map(String)), bad = new Set(f.getAll("bad").map(String));
  const owner = (await picturesToCheck()).find((o) => o.kind === kind && o.id === id);
  // Only pictures this person was shown and that still need checking.
  const now = owner?.pictures.filter((x) => seen.has(x.id)) ?? [];
  if (!owner || !now.length) redirect("/moderate/pictures?error=changed");
  const { userId, email, path } = await ownerOf(owner);
  if (ownCase(v, userId)) redirect("/moderate/pictures?error=own");
  const down = now.filter((x) => bad.has(x.id)), reason = PICTURE_REASONS[String(f.get("reason"))];
  if (down.length && !reason) redirect("/moderate/pictures?error=reason");
  if (down.length) {
    const db = admin(), { table, cols } = ROWS[owner.kind];
    const { data: row } = await db.from(table).select(cols).eq("id", owner.id).maybeSingle<Parameters<typeof withoutPicture>[0]>();
    const { error } = row ? await db.from(table).update(withoutPicture(row, down.map((x) => x.url))).eq("id", owner.id) : { error: new Error("gone") };
    if (error) { console.error("[pictures]", error.message); redirect("/moderate/pictures?error=save"); }
  }
  await Promise.all(now.map((x) => staffDid(v, { entity: "picture", id: x.id, action: bad.has(x.id) ? "take_down" : "pass", label: owner.name, hostId: owner.hostId, link: owner.link, note: bad.has(x.id) ? reason : null })));
  if (down.length) {
    const many = down.length > 1;
    if (email) await notify.host(email, many ? "We’ve taken down some of your pictures" : "We’ve taken down one of your pictures",
      p(`We check the pictures on FindYogaRetreats, and we’ve taken down ${many ? `${down.length} of yours` : "one of yours"}. ${esc(reason)}`) + p(`You can add another one at any time. ${PICTURE_RULE}`), path, "Add a picture");
  }
  redirect(`/moderate/pictures?done=${down.length ? "down" : "ok"}`);
}
