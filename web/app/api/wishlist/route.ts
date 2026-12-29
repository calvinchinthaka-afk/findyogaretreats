import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { safePath } from "@/lib/safe-next.ts";

/** Heart button: adds or removes a retreat from the signed-in guest's wishlist, then goes back. */
export async function POST(req: Request) {
  const form = await req.formData();
  const retreatId = String(form.get("retreat_id") ?? "");
  const from = new URL(req.headers.get("referer") ?? "/", req.url);
  const backRaw = String(form.get("back") ?? "") || from.pathname + from.search;
  const back = safePath(backRaw, "/wishlist");
  const v = await getViewer();
  if (!v) return NextResponse.redirect(new URL(`/signin?next=${encodeURIComponent(back)}`, req.url), 303);
  const db = admin();
  const { data } = await db.from("wishlist_items").select("retreat_id").eq("user_id", v.id).eq("retreat_id", retreatId).maybeSingle();
  if (data) await db.from("wishlist_items").delete().eq("user_id", v.id).eq("retreat_id", retreatId);
  else if (/^[0-9a-f-]{36}$/.test(retreatId)) await db.from("wishlist_items").insert({ user_id: v.id, retreat_id: retreatId });
  return NextResponse.redirect(new URL(back, req.url), 303);
}
