"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { admin } from "@/lib/supabase/server";
import { getViewer, staffCan, moderatorEmails } from "@/lib/auth";
import { hostDid, staffDid } from "@/lib/record";
import { notify } from "@/lib/emails";
import { scanText } from "@/lib/scan.ts";
import { messageDecision } from "@/lib/held.ts";
import type { Host } from "@/lib/types";
import { tooMany } from "@/lib/flood";
import { mixesExample } from "@/lib/demo.ts";

const body = z.string().trim().min(2, "Please write a message").max(5000);

async function emailOf(userId: string | null) {
  if (!userId) return "";
  return (await admin().from("profiles").select("email").eq("id", userId).single()).data?.email ?? "";
}

/**
 * Anti-bypass: until the guest has a confirmed booking with this host, messages that contain
 * contact details or "book direct" wording are blocked, flagged to a moderator and count towards the risk score.
 */
async function post(threadId: string, senderId: string, text: string, host: Host, guestId: string): Promise<boolean> {
  const db = admin();
  const { count } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("guest_id", guestId).eq("host_id", host.id).in("status", ["confirmed", "completed"]);
  // Our own staff can share a phone number when they help someone.
  const ours = senderId !== guestId && senderId !== host.user_id, flags = ours ? [] : scanText(text);
  const { stop, flag } = messageDecision(ours ? "" : text, !!count), blocked = stop;
  const { data: before } = flag ? await db.from("messages").select("id").eq("thread_id", threadId).not("scan_result", "is", null).gte("created_at", new Date(Date.now() - 86_400_000).toISOString()).limit(1) : { data: [] };
  const { data: saved } = await db.from("messages").insert({ thread_id: threadId, sender_id: senderId, body: text, blocked_content: blocked, scan_result: flags.length ? flags : null }).select("id").single();
  // One email a day for each conversation; the rest wait in the queue.
  if (flag && !before?.length) await notify.moderators(await moderatorEmails("messages"), "A message needs checking", "/moderate/flagged", blocked ? "We stopped a message because it may contain contact details." : "A message may be asking someone to book outside the site.");
  if (blocked && senderId === host.user_id) {
    await db.from("risk_signals").insert({ host_id: host.id, signal_type: "contact_details_in_message", weight: 10, detail: { flags, message: saved?.id } });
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
  const host = r.host as unknown as Host, hostEmail = await emailOf(host.user_id);
  if (mixesExample(v.email, hostEmail)) redirect(`/retreats/${slug}?ask=example#ask`);
  if (await tooMany("message", v.id)) redirect(`/retreats/${slug}?ask=busy#ask`);
  let { data: thread } = await db.from("threads").select("id").eq("guest_id", v.id).eq("retreat_id", r.id).order("created_at").limit(1).maybeSingle();
  if (!thread && (await tooMany("conversation", v.id))) redirect(`/retreats/${slug}?ask=busy#ask`);
  if (!thread) ({ data: thread } = await db.from("threads").insert({ retreat_id: r.id, host_id: host.id, guest_id: v.id, subject: r.title }).select("id").single());
  const blocked = await post(thread!.id, v.id, text.data, host, v.id);
  if (!blocked) await notify.newMessage(hostEmail, thread!.id, r.title);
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
  const to = await emailOf(isGuest ? host.user_id : t.guest_id);
  if ((isGuest || isHost) && mixesExample(v.email, to)) redirect(`/messages/${t.id}?error=example`);
  if ((isGuest || isHost) && (await tooMany("message", v.id))) redirect(`/messages/${t.id}?error=busy`);
  const blocked = await post(t.id, v.id, text.data, host, t.guest_id);
  // That someone replied is recorded. What was said stays in the conversation.
  const did = { entity: "thread", id: t.id as string, action: "reply", merge: true };
  if (isHost && !isGuest) await hostDid({ ...v, host }, { ...did, label: "a guest" });
  else if (!isGuest) await staffDid(v, { ...did, action: "wrote", label: "a guest and their host", hostId: host.id });
  if (!blocked) await notify.newMessage(to, t.id, t.subject);
  redirect(`/messages/${t.id}${blocked ? "?blocked=1" : ""}`);
}
