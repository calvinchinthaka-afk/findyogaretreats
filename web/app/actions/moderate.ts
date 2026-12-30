"use server";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { isAdmin, requireModerator } from "@/lib/auth";
import { notify } from "@/lib/emails";
import { p } from "@/lib/email";
import { esc, slugify } from "@/lib/format";
import { cancelBooking, loadBooking } from "@/lib/bookings";
import { recomputeHostStatus } from "@/lib/verification";
import type { Host, Retreat, RetreatVersion, Role } from "@/lib/types";
import { itemsFromForm } from "@/lib/listing-review";
import { contentOf } from "@/lib/retreat-content.ts";

const DEMO_DOMAIN = "@demo.findyogaretreats.com";
const s = (f: FormData, k: string, max = 2000) => String(f.get(k) ?? "").trim().slice(0, max);
async function log(entity: string, id: string, moderator: string, action: string, note?: string) {
  await admin().from("moderation_log").insert({ entity, entity_id: id, moderator_id: moderator, action, note: note || null });
}
async function hostEmail(hostId: string) {
  const { data } = await admin().from("hosts").select("user_id, profile:profiles!hosts_user_id_fkey(email)").eq("id", hostId).single();
  return (data?.profile as unknown as { email: string } | null)?.email ?? "";
}

/** Approve, ask for changes, or reject a listing version. Approval copies it live. */
export async function reviewVersion(f: FormData) {
  const v = await requireModerator();
  const versionId = s(f, "version_id"), decision = s(f, "decision"), note = s(f, "note");
  const db = admin();
  const { data: ver } = await db.from("retreat_versions").select("*").eq("id", versionId).single<RetreatVersion>();
  if (!ver) redirect("/moderate");
  const { data: r } = await db.from("retreats").select("*, host:hosts(*)").eq("id", ver.retreat_id).single<Retreat & { host: Host }>();
  const back = `/moderate/retreats/${ver.retreat_id}`;
  // The host may have changed or withdrawn it while this page was open: never publish something nobody has read.
  if (ver.status !== "in_review" || (ver.submitted_at ?? "") !== s(f, "submitted_at")) redirect(`${back}?error=changed`);
  if (decision !== "approve" && !note) redirect(`${back}?error=note`);
  if (decision === "approve" && r!.host.verification_status !== "verified" && !r!.host.is_sample) redirect(`${back}?error=unverified`);
  const now = new Date().toISOString();
  if (decision === "approve") {
    await db.from("retreat_versions").update({ status: "superseded" }).eq("retreat_id", r!.id).eq("status", "approved");
    await db.from("retreat_versions").update({ status: "approved", note: note || null, reviewed_by: v.id, reviewed_at: now }).eq("id", versionId);
    await db.from("retreats").update({ ...contentOf(ver.content), status: "live", published_version_id: versionId, review_note: null, review_items: [], published_at: r!.published_at ?? now, updated_at: now }).eq("id", r!.id);
    await notify.host(await hostEmail(r!.host_id), `Approved: ${ver.content.title}`, p(`Your listing “${esc(ver.content.title)}” is approved and live.`) + (note ? p(`Note from our team: ${esc(note)}`) : ""), `/retreats/${r!.slug}`, "See it live");
  } else {
    await db.from("retreat_versions").update({ status: "changes_needed", note, reviewed_by: v.id, reviewed_at: now }).eq("id", versionId);
    if (r!.status !== "live") await db.from("retreats").update({ status: decision === "reject" ? "archived" : "changes_needed", review_note: note }).eq("id", r!.id);
    else await db.from("retreats").update({ review_note: note }).eq("id", r!.id);
    await notify.host(await hostEmail(r!.host_id), `Changes needed: ${ver.content.title}`,
      p(r!.status === "live" ? "Your changes weren’t published yet. The current version stays live." : "Before your listing goes live, please make these changes:") + `<blockquote>${esc(note)}</blockquote>`, `/host/retreats/${r!.id}`, "Edit listing");
  }
  await log("retreat", r!.id, v.id, decision, note);
  redirect(`/moderate?done=${decision}`);
}

/** Manage any listing: send remarks back (keep live or unpublish), republish, or delete (archive). */
export async function manageListing(f: FormData) {
  const v = await requireModerator();
  const id = s(f, "retreat_id"), decision = s(f, "decision"), note = s(f, "note");
  const db = admin();
  const { data: r } = await db.from("retreats").select("*, host:hosts(*)").eq("id", id).single<Retreat & { host: Host }>();
  if (!r) redirect("/moderate/retreats");
  const back = `/moderate/retreats/${id}`;
  const items = itemsFromForm(f);
  const now = new Date().toISOString();
  const list = items.map((i) => `<li><b>${esc(i.label)}:</b> ${esc(i.note)}</li>`).join("");
  const email = await hostEmail(r.host_id);

  if (decision === "remarks" || decision === "unpublish") {
    if (!items.length && !note) redirect(`${back}?error=remarks`);
    const unpublish = decision === "unpublish";
    await db.from("retreats").update({ review_items: items, review_note: note || null, ...(unpublish ? { status: "changes_needed" } : {}), updated_at: now }).eq("id", id);
    await notify.host(email, `${unpublish ? "Unpublished" : "Changes requested"}: ${r.title}`,
      p(unpublish ? "We’ve taken your listing off the site until these changes are made:" : r.status === "live" ? "Your listing stays live, but please make these changes:" : "Before your listing goes live, please make these changes:")
      + (list ? `<ul>${list}</ul>` : "") + (note ? `<blockquote>${esc(note)}</blockquote>` : "") + p("Edit the listing and send it for review. The list is also in your dashboard."),
      `/host/retreats/${id}`, "Edit listing");
  } else if (decision === "republish") {
    if (!r.published_version_id) redirect(`${back}?error=never`);
    await db.from("retreats").update({ status: "live", review_items: [], review_note: null, updated_at: now }).eq("id", id);
    await notify.host(email, `Live again: ${r.title}`, p(`Your listing “${esc(r.title)}” is live again.`), `/retreats/${r.slug}`, "See it live");
  } else if (decision === "delete") {
    if (s(f, "confirm") !== "yes") redirect(`${back}?error=confirm`);
    const { count } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("retreat_id", id).in("status", ["confirmed", "pending_payment"]);
    if ((count ?? 0) > 0) redirect(`${back}?error=bookings`);
    await db.from("retreats").update({ status: "archived", review_note: note || "Removed by our team", updated_at: now }).eq("id", id);
    await db.from("retreat_versions").update({ status: "draft" }).eq("retreat_id", id).eq("status", "in_review"); // out of the review queue
    await notify.host(email, `Removed: ${r.title}`, p(`Your listing “${esc(r.title)}” has been removed from FindYogaRetreats.`) + (note ? `<blockquote>${esc(note)}</blockquote>` : ""), "/host/retreats", "Your retreats");
  } else redirect(back);
  await log("retreat", id, v.id, decision, [note, ...items.map((i) => `${i.label}: ${i.note}`)].filter(Boolean).join(" | "));
  redirect(`${back}?done=${decision}`);
}

/** Pass or fail one verification check. */
export async function checkVerification(f: FormData) {
  const v = await requireModerator();
  const id = s(f, "id"), decision = s(f, "decision"), note = s(f, "note", 500), expires = s(f, "expires_at", 10) || null;
  const db = admin();
  const { data: ver } = await db.from("verifications").select("host_id, type").eq("id", id).single();
  if (!ver) redirect("/moderate/hosts");
  if (decision === "fail" && !note) redirect(`/moderate/hosts/${ver.host_id}?error=note`);
  await db.from("verifications").update({ status: decision === "pass" ? "passed" : "failed", note: note || null, checked_by: v.id, checked_at: new Date().toISOString(), ...(expires ? { expires_at: expires } : {}) }).eq("id", id);
  const status = await recomputeHostStatus(ver.host_id);
  await log("host", ver.host_id, v.id, `${ver.type}_${decision}`, note);
  if (decision === "fail") await notify.host(await hostEmail(ver.host_id), "Please check your verification", p(`We couldn’t pass your ${ver.type.replaceAll("_", " ")} check: ${esc(note)}`), "/host/verification", "Open verification");
  if (status === "verified") await notify.host(await hostEmail(ver.host_id), "You’re verified", p("All checks passed. Your listings can now be approved and go live."), "/host", "Open your dashboard");
  redirect(`/moderate/hosts/${ver.host_id}?saved=1`);
}

/** Record a venue call that happened (creates the check if the host hasn't requested one). */
export async function recordVenueCall(f: FormData) {
  const v = await requireModerator();
  const hostId = s(f, "host_id");
  const db = admin();
  const row = { status: "passed", note: s(f, "note", 500) || "Video call done", checked_by: v.id, checked_at: new Date().toISOString() };
  // Close the host's open request, so it leaves the queue.
  const { data: asked } = await db.from("verifications").update(row).eq("host_id", hostId).eq("type", "venue_call").in("status", ["requested", "pending"]).select("id");
  if (!asked?.length) await db.from("verifications").insert({ ...row, host_id: hostId, type: "venue_call" });
  await recomputeHostStatus(hostId);
  await log("host", hostId, v.id, "venue_call_pass");
  redirect(`/moderate/hosts/${hostId}?saved=1`);
}

/** Commission, trust level, founding flag; suspend or reinstate. */
export async function updateHost(f: FormData) {
  const v = await requireModerator();
  const id = s(f, "id"), action = s(f, "action"), note = s(f, "note", 1000);
  const db = admin();
  const pct = (k: string) => { const x = s(f, k); return x === "" ? null : Math.min(0.5, Math.max(0, Number(x) / 100)); };
  if (action === "suspend") {
    if (!note) redirect(`/moderate/hosts/${id}?error=note`);
    await db.from("hosts").update({ verification_status: "suspended", review_note: note }).eq("id", id);
    await notify.host(await hostEmail(id), "Your listings are paused", p(esc(note)) + p("Reply to this email if you have questions."), "/host", "Open dashboard");
  } else if (action === "reinstate") {
    await db.from("hosts").update({ verification_status: "pending", review_note: null }).eq("id", id);
    await recomputeHostStatus(id);
  } else {
    const trust = s(f, "trust_status");
    await db.from("hosts").update({
      commission_rate: pct("commission"), referral_commission_rate: pct("referral"), founding_host: f.get("founding") === "on",
      ...(["new", "standard", "trusted"].includes(trust) ? { trust_status: trust } : {}),
    }).eq("id", id);
  }
  await log("host", id, v.id, action || "update", note);
  redirect(`/moderate/hosts/${id}?saved=1`);
}

export async function holdBooking(f: FormData) {
  const v = await requireModerator();
  const id = s(f, "id"), hold = f.get("hold") === "1", reason = s(f, "reason", 500);
  // Moderators can put money on hold; only an admin can release it.
  if (!hold && !isAdmin(v)) redirect("/moderate/bookings?error=admin");
  if (hold && !reason) redirect("/moderate/bookings?error=reason");
  await admin().from("bookings").update({ on_hold: hold, hold_reason: hold ? reason : null }).eq("id", id);
  await log("booking", id, v.id, hold ? "hold" : "release_hold", reason);
  redirect(`/moderate/bookings?done=${hold ? "held" : "released"}`);
}

export async function moderatorCancel(f: FormData) {
  const v = await requireModerator();
  // Cancelling with a full refund moves money: admins only.
  if (!isAdmin(v)) redirect("/moderate/bookings?error=admin");
  const id = s(f, "id"), reason = s(f, "reason", 500);
  if (!reason) redirect("/moderate/bookings?error=reason");
  if (s(f, "confirm_word", 20).toUpperCase() !== "CANCEL") redirect("/moderate/bookings?error=word");
  const b = await loadBooking({ id });
  if (!b) redirect("/moderate/bookings");
  try { await cancelBooking(b, "moderator", reason); } catch (e) { redirect(`/moderate/bookings?error=${encodeURIComponent((e as Error).message)}`); }
  await log("booking", id, v.id, "cancel_full_refund", reason);
  redirect("/moderate/bookings?done=cancelled");
}

export async function moderateCommunity(f: FormData) {
  const v = await requireModerator();
  const table = s(f, "kind") === "answer" ? "community_answers" : "community_posts";
  const status = s(f, "status");
  if (!["live", "removed"].includes(status)) redirect("/moderate/community");
  const db = admin();
  const { data: was } = await db.from(table).select("status").eq("id", s(f, "id")).maybeSingle<{ status: string }>();
  await db.from(table).update({ status }).eq("id", s(f, "id"));
  await log(table, s(f, "id"), v.id, status);
  // The person who asked hears about an answer once it can be read.
  if (table === "community_answers" && status === "live" && was?.status === "flagged") {
    const { data: a } = await db.from("community_answers").select("author_id, post:community_posts!community_answers_post_id_fkey(id, title, author_id, author:profiles!community_posts_author_id_fkey(email))").eq("id", s(f, "id")).maybeSingle();
    const post = a?.post as unknown as { id: string; title: string; author_id: string; author: { email: string } } | undefined;
    if (post && post.author_id !== a!.author_id) await notify.newAnswer(post.author.email, post.title, post.id);
  }
  redirect("/moderate/community?done=1");
}

export async function saveArticle(f: FormData) {
  const v = await requireModerator();
  const id = s(f, "id");
  const title = s(f, "title", 200);
  if (title.length < 5) redirect(`/moderate/magazine${id ? `?edit=${id}` : "?new=1"}&error=1`);
  const publish = f.get("status") === "published";
  const row = {
    title, excerpt: s(f, "excerpt", 400) || null, body: s(f, "body", 50000), cover_url: s(f, "cover_url", 500) || null, kind: s(f, "kind") || "story",
    author_name: s(f, "author_name", 120) || null, host_id: s(f, "host_id") || null, featured: f.get("featured") === "on", status: publish ? "published" : "draft",
  };
  const db = admin();
  if (id) {
    const { data: old } = await db.from("articles").select("published_at").eq("id", id).single();
    await db.from("articles").update({ ...row, published_at: publish ? old?.published_at ?? new Date().toISOString() : old?.published_at ?? null }).eq("id", id);
  } else {
    await db.from("articles").insert({ ...row, slug: `${slugify(title)}-${Date.now().toString(36).slice(-4)}`, published_at: publish ? new Date().toISOString() : null });
  }
  await log("article", id || "00000000-0000-0000-0000-000000000000", v.id, publish ? "publish" : "save", title);
  redirect("/moderate/magazine?saved=1");
}

/** Journal list: publish or unpublish one article. */
export async function setArticleStatus(f: FormData) {
  const v = await requireModerator();
  const id = s(f, "id"), publish = f.get("publish") === "1";
  const db = admin();
  const { data: a } = await db.from("articles").select("title, published_at").eq("id", id).single();
  if (!a) redirect("/moderate/magazine");
  await db.from("articles").update({ status: publish ? "published" : "draft", published_at: publish ? a.published_at ?? new Date().toISOString() : a.published_at }).eq("id", id);
  await log("article", id, v.id, publish ? "publish" : "unpublish", a.title);
  redirect(`/moderate/magazine?saved=${publish ? "published" : "unpublished"}`);
}

export async function reviewMerch(f: FormData) {
  const v = await requireModerator();
  const status = s(f, "decision") === "live" ? "live" : "draft";
  await admin().from("merch_designs").update({ status, ...(status === "draft" ? { host_approved: false } : {}) }).eq("id", s(f, "id"));
  await log("merch", s(f, "id"), v.id, status);
  redirect("/moderate/merch?done=1");
}

export async function markContact(f: FormData) {
  await requireModerator();
  await admin().from("contact_messages").update({ status: f.get("status") === "new" ? "new" : "handled" }).eq("id", s(f, "id"));
  redirect("/moderate/contact");
}

export async function setRole(f: FormData) {
  const v = await requireModerator();
  if (!isAdmin(v)) redirect("/moderate/team?error=admin");
  const email = s(f, "email", 200).toLowerCase(), role = s(f, "role");
  const db = admin();
  const { data: target } = await db.from("profiles").select("id, roles").eq("email", email).maybeSingle();
  if (!target) redirect("/moderate/team?error=nouser");
  // The demo admin is open to anyone while demo logins are on: it must never hand out real access.
  if (v.email.endsWith(DEMO_DOMAIN) && !email.endsWith(DEMO_DOMAIN)) redirect("/moderate/team?error=demo");
  if (target.id === v.id) redirect("/moderate/team?error=self");
  const roles = new Set<Role>(target.roles as Role[]);
  roles.delete("moderator"); roles.delete("admin");
  if (role === "moderator" || role === "admin") roles.add(role);
  await db.from("profiles").update({ roles: [...roles] }).eq("id", target.id);
  if (role === "moderator" || role === "admin") await notify.host(email, "You’re now a FindYogaRetreats moderator", p("You’ll get emails when hosts, listings or community posts need checking."), "/moderate", "Open the review queue");
  await log("profile", target.id, v.id, `role_${role}`);
  redirect("/moderate/team?saved=1");
}
