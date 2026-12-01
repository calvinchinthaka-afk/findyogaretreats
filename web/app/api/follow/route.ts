import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";

/** Follow / unfollow a host (followers are emailed when the host adds new dates). */
export async function POST(req: Request) {
  const form = await req.formData();
  const hostId = String(form.get("host_id") ?? "");
  const slug = String(form.get("slug") ?? "");
  const back = `/hosts/${encodeURIComponent(slug)}`;
  const v = await getViewer();
  if (!v) return NextResponse.redirect(new URL(`/signin?next=${encodeURIComponent(back)}`, req.url), 303);
  const db = admin();
  const { data } = await db.from("host_follows").select("host_id").eq("user_id", v.id).eq("host_id", hostId).maybeSingle();
  if (data) await db.from("host_follows").delete().eq("user_id", v.id).eq("host_id", hostId);
  else if (/^[0-9a-f-]{36}$/.test(hostId)) await db.from("host_follows").insert({ user_id: v.id, host_id: hostId });
  return NextResponse.redirect(new URL(back, req.url), 303);
}
