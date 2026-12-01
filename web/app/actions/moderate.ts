"use server";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { requireModerator } from "@/lib/auth";
import { env } from "@/lib/env";
import { sendEmail, button, p } from "@/lib/email";
import { esc } from "@/lib/format";
import { cancelBooking, hostEmailFor, loadBooking } from "@/lib/bookings";
import type { Host, Retreat } from "@/lib/types";

async function log(entity: "retreat" | "host" | "booking", id: string, moderator: string, action: string, note?: string) {
  await admin().from("moderation_log").insert({ entity, entity_id: id, moderator_id: moderator, action, note: note || null });
}

export async function reviewRetreat(formData: FormData) {
  const v = await requireModerator();
  const id = String(formData.get("id"));
  const decision = String(formData.get("decision")) as "approved" | "changes_requested" | "rejected";
  const note = String(formData.get("note") || "").trim();
  if (!["approved", "changes_requested", "rejected"].includes(decision)) redirect(`/moderate/retreats/${id}`);
  if (decision !== "approved" && !note) redirect(`/moderate/retreats/${id}?error=note`);
  const db = admin();
  const { data: r } = await db.from("retreats").select("*, host:hosts(*)").eq("id", id).single();
  if (!r) redirect("/moderate");
  const retreat = r as Retreat & { host: Host };
  await db.from("retreats").update({
    status: decision, moderation_note: note || null,
    ...(decision === "approved" && !retreat.published_at ? { published_at: new Date().toISOString() } : {}),
  }).eq("id", id);
  await log("retreat", id, v.id, decision, note);

  const link = `${env.siteUrl}/host/retreats/${id}`;
  const subject = decision === "approved" ? `Your retreat is live: ${retreat.title}` : decision === "changes_requested" ? `Changes needed: ${retreat.title}` : `Your retreat wasn’t approved: ${retreat.title}`;
  const body = decision === "approved"
    ? p(`Good news: “${esc(retreat.title)}” is approved and visible to guests.`) +
      (retreat.host.payouts_enabled ? "" : p("<b>One more step:</b> set up payouts so guests can book.")) +
      (note ? p(`Note from our team: ${esc(note)}`) : "") + button(`${env.siteUrl}/retreats/${retreat.slug}`, "See it live")
    : p(decision === "changes_requested" ? `Thanks for submitting “${esc(retreat.title)}”. Before it goes live, please make these changes:` : `We can’t publish “${esc(retreat.title)}”.`) +
      `<blockquote style="border-left:3px solid #c4673f;margin:12px 0;padding:4px 12px">${esc(note)}</blockquote>` + button(link, decision === "changes_requested" ? "Edit retreat" : "Open retreat");
  await sendEmail(await hostEmailFor(retreat.host), subject, body);
  redirect(`/moderate?done=${decision}`);
}

export async function reviewHost(formData: FormData) {
  const v = await requireModerator();
  const id = String(formData.get("id"));
  const decision = String(formData.get("decision")) as Host["status"];
  const note = String(formData.get("note") || "").trim();
  const rate = String(formData.get("commission_rate") || "").trim();
  if (!["approved", "rejected", "suspended", "pending"].includes(decision)) redirect(`/moderate/hosts/${id}`);
  if ((decision === "rejected" || decision === "suspended") && !note) redirect(`/moderate/hosts/${id}?error=note`);
  const db = admin();
  const { data: host } = await db.from("hosts").select("*").eq("id", id).single<Host>();
  if (!host) redirect("/moderate/hosts");
  const commission = rate === "" ? null : Math.min(0.5, Math.max(0, Number(rate) / 100));
  await db.from("hosts").update({ status: decision, review_note: note || null, reviewed_by: v.id, reviewed_at: new Date().toISOString(), commission_rate: commission }).eq("id", id);
  await log("host", id, v.id, decision, [note, rate !== "" ? `commission ${rate}%` : ""].filter(Boolean).join(" · "));
  if (decision !== host.status) {
    const to = await hostEmailFor(host);
    if (decision === "approved") await sendEmail(to, "You’re a verified host", p(`Welcome, ${esc(host.name)}. Your host account is approved. Retreats you submit can now go live after review.`) + button(`${env.siteUrl}/host`, "Open your dashboard"));
    else if (decision === "rejected" || decision === "suspended") await sendEmail(to, `Your host account was ${decision}`, p(esc(note)) + p("Reply to this email if you have questions."));
  }
  redirect(`/moderate/hosts/${id}?saved=1`);
}

export async function holdBooking(formData: FormData) {
  const v = await requireModerator();
  const id = String(formData.get("id"));
  const hold = formData.get("hold") === "1";
  const reason = String(formData.get("reason") || "").trim();
  if (hold && !reason) redirect(`/moderate/bookings?error=reason`);
  await admin().from("bookings").update({ on_hold: hold, hold_reason: hold ? reason : null }).eq("id", id);
  await log("booking", id, v.id, hold ? "hold" : "release_hold", reason);
  redirect(`/moderate/bookings?done=${hold ? "held" : "released"}`);
}

export async function moderatorCancel(formData: FormData) {
  const v = await requireModerator();
  const id = String(formData.get("id"));
  const reason = String(formData.get("reason") || "").trim();
  if (!reason) redirect(`/moderate/bookings?error=reason`);
  const b = await loadBooking({ id });
  if (!b) redirect("/moderate/bookings");
  try {
    await cancelBooking(b, "moderator", reason);
  } catch (e) {
    redirect(`/moderate/bookings?error=${encodeURIComponent((e as Error).message)}`);
  }
  await log("booking", id, v.id, "cancel_full_refund", reason);
  redirect(`/moderate/bookings?done=cancelled`);
}

export async function markContact(formData: FormData) {
  await requireModerator();
  await admin().from("contact_messages").update({ status: formData.get("status") === "new" ? "new" : "handled" }).eq("id", String(formData.get("id")));
  redirect("/moderate/contact");
}

export async function setRole(formData: FormData) {
  const v = await requireModerator();
  if (v.profile.role !== "admin") redirect("/moderate/team?error=admin");
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const role = String(formData.get("role"));
  if (!["moderator", "admin", "guest", "host"].includes(role)) redirect("/moderate/team");
  const db = admin();
  const { data: target } = await db.from("profiles").select("id, role").ilike("email", email).maybeSingle();
  if (!target) redirect("/moderate/team?error=nouser");
  if (target.id === v.id) redirect("/moderate/team?error=self");
  // Taking moderator rights away returns someone to host (if they have a host profile) or guest.
  let newRole = role;
  if (role === "guest") {
    const { data: h } = await db.from("hosts").select("id").eq("user_id", target.id).maybeSingle();
    newRole = h ? "host" : "guest";
  }
  await db.from("profiles").update({ role: newRole }).eq("id", target.id);
  if (newRole === "moderator" || newRole === "admin") {
    await sendEmail(email, "You’re now a FindYogaRetreats moderator", p("You’ll get an email whenever a host or retreat needs checking.") + button(`${env.siteUrl}/moderate`, "Open the review queue"));
  }
  redirect("/moderate/team?saved=1");
}
