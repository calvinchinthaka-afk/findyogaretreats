import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { safePath } from "@/lib/safe-next.ts";
import { isId } from "@/lib/saved-cookie.ts";

/** Follow or stop following a host (followers are emailed when the host adds new dates). */
export async function POST(req: Request) {
  const form = await req.formData();
  const hostId = String(form.get("host_id") ?? "");
  const page = `/hosts/${encodeURIComponent(String(form.get("slug") ?? ""))}`;
  const v = await getViewer();
  // We need an email address to tell them about new dates, so this one needs an account.
  if (!v) return NextResponse.redirect(new URL(`/signin?next=${encodeURIComponent(`${page}?follow=1`)}`, req.url), 303);
  if (isId(hostId)) {
    const db = admin();
    const asked = form.get("want");
    const on = asked === "1" || asked === "0" ? asked === "1" : !(await db.from("host_follows").select("host_id").eq("user_id", v.id).eq("host_id", hostId).maybeSingle()).data;
    if (on) await db.from("host_follows").upsert({ user_id: v.id, host_id: hostId }, { onConflict: "user_id,host_id", ignoreDuplicates: true });
    else await db.from("host_follows").delete().eq("user_id", v.id).eq("host_id", hostId);
  }
  return NextResponse.redirect(new URL(safePath(form.get("back"), page), req.url), 303);
}
