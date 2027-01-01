"use server";
import { redirect } from "next/navigation";
import { requireArea } from "@/lib/auth";
import { changesToCheck } from "@/lib/change-data";
import { staffDid } from "@/lib/record";
import { ownCase } from "@/lib/staff.ts";
import { admin } from "@/lib/supabase/server";

/** Marks one host's latest changes as checked. If they have changed something since the page was opened, it is shown first. */
export async function checkChanges(f: FormData) {
  const v = await requireArea("hosts");
  const id = String(f.get("host_id"));
  const { data: h } = await admin().from("hosts").select("user_id").eq("id", id).maybeSingle<{ user_id: string | null }>();
  if (ownCase(v, h?.user_id)) redirect("/moderate/changes?error=own");
  const rows = (await changesToCheck()).get(id);
  if (!rows?.length || Date.parse(rows[0].last_at) > Date.parse(String(f.get("upto")))) redirect("/moderate/changes?error=changed");
  await staffDid(v, { entity: "host", id, action: "changes_checked", label: rows[0].host?.name, hostId: id, note: String(f.get("note") ?? "").trim().slice(0, 500) || null });
  redirect("/moderate/changes?done=1");
}
