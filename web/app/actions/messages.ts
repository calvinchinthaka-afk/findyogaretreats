"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { admin } from "@/lib/supabase/server";
import { getViewer, staffCan, moderatorEmails } from "@/lib/auth";
import { hostDid, staffDid } from "@/lib/record";
import { notify } from "@/lib/emails";
import { scanText } from "@/lib/scan.ts";
import type { Host } from "@/lib/types";

const body = z.string().trim().min(2, "Please write a message").max(5000);

async function emailOf(userId: string | null) {
  if (!userId) return "";
  return (await admin().from("profiles").select("email").eq("id", userId).single()).data?.email ?? "";
}

/**
 * Anti-bypass: until the guest has a confirmed booking with this host, messages that contain
 * contact details or "book direct" wording are blocked, logged and count towards the risk score.
 */
async function post(threadId: string, senderId: string, text: string, host: Host, guestId: string): Promise<boolean> {
  const db = admin();
  const { count } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("guest_id", guestId).eq("host_id", host.id).in("status", ["confirmed", "completed"]);
  const flags = scanText(text);
  const blocked = !count && flags.length > 0;
  await db.from("messages").insert({ thread_id: threadId, sender_id: senderId, body: text, blocked_content: blocked, scan_result: flags.length ? flags : null });
  if (blocked && senderId === host.user_id) {
    await db.from("risk_signals").insert({ host_id: host.id, signal_type: "contact_details_in_message", weight: 10, detail: { flags } });
    await db.from("hosts").update({ risk_score: Number(host.risk_score) + 10 }).eq("id", host.id);
    const { count: repeats } = await db.from("risk_signals").select("id", { count: "exact", head: true }).eq("host_id", host.id).eq("signal_type", "contact_details_in_message");
    if ((repeats ?? 0) >= 3) await notify.moderators(await moderatorEmails("hosts"), `Repeated contact details: ${host.name}`, `/moderate/hosts/${host.id}`, "A host has tried to share contact details before booking 3 or more times.");
  }
  if (!blocked) await db.from("threads").update({ last_message_at: new Date().toISOString() }).eq("id", threadId);
  return blocked;
}

/** Guest asks a host a question from a retreat page. Starts (or continues) a thread. */
export async function askHost(formData: FormData) {
  const retreatId = String(formData.get("retreat_id"));
  const slug = String(formData.get("slug"));
  const v = await getViewer();
  if (!v) redirect(`/signin?next=${encodeURIComponent(`/retreats/${slug}#ask`)}`);
  const text = body.safeParse(formData.get("message"));
  if (!text.success) redirect(`/retreats/${slug}?ask=empty#ask`);
  const db = admin();
  const { data: r } = await db.from("retreats").select("id, title, host:hosts(*)").eq("id", retreatId).single();
  if (!r) redirect("/search");
  const host = r.host as unknown as Host;
  let { data: thread } = await db.from("threads").select("id").eq("guest_id", v.id).eq("retreat_id", r.id).order("created_at").limit(1).maybeSingle();
  if (!thread) ({ data: thread } = await db.from("threads").insert({ retreat_id: r.id, host_id: host.id, guest_id: v.id, subject: r.title }).select("id").single());
  const blocked = await post(thread!.id, v.id, text.data, host, v.id);
  if (!blocked) await notify.newMessage(await emailOf(host.user_id), thread!.id, r.title);
  redirect(`/messages/${thread!.id}?${blocked ? "blocked=1" : "sent=1"}`);
}

/** Reply in an existing thread (guest, host or moderator). */
export async function reply(formData: FormData) {
  const threadId = String(formData.get("thread_id"));
  const v = await getViewer();
  if (!v) redirect(`/signin?next=/messages/${threadId}`);
  const text = body.safeParse(formData.get("message"));
  if (!text.success) redirect(`/messages/${threadId}?error=empty`);
  const db = admin();
  const { data: t } = await db.from("threads").select("*, host:hosts(*)").eq("id", threadId).single();
  if (!t) redirect("/messages");
  const host = t.host as Host;
  const isGuest = t.guest_id === v.id, isHost = host.user_id === v.id;
  if (!isGuest && !isHost && !staffCan(v, "messages")) redirect("/messages");
  const blocked = await post(t.id, v.id, text.data, host, t.guest_id);
  // That someone replied is recorded. What was said stays in the conversation.
  const did = { entity: "thread", id: t.id as string, action: "reply", merge: true };
  if (isHost && !isGuest) await hostDid({ ...v, host }, { ...did, label: "a guest" });
  else if (!isGuest) await staffDid(v, { ...did, action: "wrote", label: "a guest and their host", hostId: host.id });
  if (!blocked) await notify.newMessage(await emailOf(isGuest ? host.user_id : t.guest_id), t.id, t.subject);
  redirect(`/messages/${t.id}${blocked ? "?blocked=1" : ""}`);
}
