"use server";
import { redirect } from "next/navigation";
import { isAdmin, requireArea } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { flaggedMessages } from "@/lib/flagged-data";
import { staffDid } from "@/lib/record";
import { notify } from "@/lib/emails";
import { ownCase } from "@/lib/staff.ts";

/** A moderator's decision on a flagged message: keep it back, or deliver it because we got it wrong. */
export async function decideMessage(f: FormData) {
  const v = await requireArea("messages");
  const id = String(f.get("id")), deliver = f.get("decision") === "deliver";
  const m = (await flaggedMessages()).find((x) => x.id === id);
  if (!m) redirect("/moderate/flagged?error=changed");
  if (ownCase(v, m.thread.host.user_id) || (m.thread.guest_id === v.id && !isAdmin(v))) redirect("/moderate/flagged?error=own");
  const db = admin(), { host, guest_id, subject } = m.thread, send = deliver && m.blocked_content;
  if (send) {
    const { error } = await db.from("messages").update({ blocked_content: false }).eq("id", m.id);
    if (error) { console.error("[flagged]", error.message); redirect("/moderate/flagged?error=save"); }
    await db.from("threads").update({ last_message_at: new Date().toISOString() }).eq("id", m.thread_id);
    // It wasn't the host's mistake, so it no longer counts against them.
    const { data: gone } = await db.from("risk_signals").delete().contains("detail", { message: m.id }).select("weight");
    if (gone?.length) {
      const { data: h } = await db.from("hosts").select("risk_score").eq("id", host.id).maybeSingle<{ risk_score: number }>();
      await db.from("hosts").update({ risk_score: Math.max(0, Number(h?.risk_score ?? 0) - Number(gone[0].weight)) }).eq("id", host.id);
    }
  }
  // Who and when, never what was written.
  await staffDid(v, { entity: "message", id: m.id, action: send ? "deliver" : m.blocked_content ? "keep_back" : "seen", label: host.name, hostId: host.id, link: `/messages/${m.thread_id}` });
  if (send) {
    const to = m.sender_id === guest_id ? host.user_id : guest_id;
    const { data: p } = to ? await db.from("profiles").select("email").eq("id", to).maybeSingle<{ email: string }>() : { data: null };
    if (p) await notify.newMessage(p.email, m.thread_id, subject);
  }
  redirect(`/moderate/flagged?done=${send ? "sent" : "kept"}`);
}
