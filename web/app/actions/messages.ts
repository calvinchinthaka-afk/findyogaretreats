"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { admin } from "@/lib/supabase/server";
import { getViewer, isModerator } from "@/lib/auth";
import { sendEmail, button, p } from "@/lib/email";
import { env } from "@/lib/env";
import { esc } from "@/lib/format";
import { hostEmailFor } from "@/lib/bookings";
import type { Host } from "@/lib/types";

const body = z.string().trim().min(2, "Please write a message").max(5000);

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
  let { data: thread } = await db.from("threads").select("id").eq("guest_id", v.id).eq("retreat_id", r.id).is("booking_id", null).maybeSingle();
  if (!thread) {
    ({ data: thread } = await db.from("threads").insert({ retreat_id: r.id, host_id: host.id, guest_id: v.id, subject: r.title }).select("id").single());
  }
  await db.from("messages").insert({ thread_id: thread!.id, sender_id: v.id, body: text.data });
  await db.from("threads").update({ last_message_at: new Date().toISOString() }).eq("id", thread!.id);
  await sendEmail(await hostEmailFor(host), `New question about ${r.title}`,
    p(`${esc(v.profile.full_name || v.email)} asked:`) + p(`“${esc(text.data)}”`) + button(`${env.siteUrl}/messages/${thread!.id}`, "Reply"));
  redirect(`/messages/${thread!.id}?sent=1`);
}

/** Reply in an existing thread (guest, host or moderator). */
export async function reply(formData: FormData) {
  const threadId = String(formData.get("thread_id"));
  const v = await getViewer();
  if (!v) redirect(`/signin?next=/messages/${threadId}`);
  const text = body.safeParse(formData.get("message"));
  if (!text.success) redirect(`/messages/${threadId}?error=empty`);
  const db = admin();
  const { data: t } = await db.from("threads").select("*, host:hosts(*), guest:profiles(email, full_name)").eq("id", threadId).single();
  if (!t) redirect("/account");
  const host = t.host as Host;
  const isGuest = t.guest_id === v.id, isHost = host.user_id === v.id;
  if (!isGuest && !isHost && !isModerator(v)) redirect("/account");
  await db.from("messages").insert({ thread_id: t.id, sender_id: v.id, body: text.data });
  await db.from("threads").update({ last_message_at: new Date().toISOString() }).eq("id", t.id);
  const to = isGuest ? await hostEmailFor(host) : (t.guest as { email: string }).email;
  const from = esc(isHost ? host.name : v.profile.full_name || "A guest");
  await sendEmail(to, `New message: ${t.subject}`, p(`${from} wrote:`) + p(`“${esc(text.data)}”`) + button(`${env.siteUrl}/messages/${t.id}`, "Reply"));
  redirect(`/messages/${t.id}`);
}
