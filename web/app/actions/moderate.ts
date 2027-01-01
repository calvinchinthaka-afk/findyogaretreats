"use server";
import { teamPicture } from "@/lib/picture-check.ts";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { isAdmin, requireAdmin, requireArea, type Viewer } from "@/lib/auth";
import { staffDid } from "@/lib/record";
import { change, compare, type Change } from "@/lib/activity.ts";
import { accessText, isArea, ownCase } from "@/lib/staff.ts";
import { notify } from "@/lib/emails";
import { p } from "@/lib/email";
import { esc, slugify } from "@/lib/format";
import { cancelBooking, loadBooking } from "@/lib/bookings";
import { recomputeHostStatus } from "@/lib/verification";
import type { Host, Retreat, RetreatVersion, Role } from "@/lib/types";
import { REPORT_TOPIC } from "@/lib/report.ts";
import { unticked } from "@/lib/moderator-rules.ts";
import { itemsFromForm } from "@/lib/listing-review";
import { contentOf } from "@/lib/retreat-content.ts";
import { isDemoEmail } from "@/lib/demo.ts";
import { say } from "@/lib/say.ts";

const s = (f: FormData, k: string, max = 2000) => String(f.get(k) ?? "").trim().slice(0, max);
async function hostEmail(hostId: string) {
  const { data } = await admin().from("hosts").select("user_id, profile:profiles!hosts_user_id_fkey(email)").eq("id", hostId).single();
  return (data?.profile as unknown as { email: string } | null)?.email ?? "";
}

/** True when this host account belongs to the moderator who is deciding. Someone else on the team has to do it. */
async function isOwnHost(v: Viewer, hostId: string): Promise<boolean> {
  const { data } = await admin().from("hosts").select("user_id").eq("id", hostId).maybeSingle<{ user_id: string | null }>();
  return ownCase(v, data?.user_id);
}

/** Approve, ask for changes, or reject a listing version. Approval copies it live. */
export async function reviewVersion(f: FormData) {
  const v = await requireArea("retreats");
  const versionId = s(f, "version_id"), decision = s(f, "decision"), note = s(f, "note");
  const db = admin();
  const { data: ver } = await db.from("retreat_versions").select("*").eq("id", versionId).single<RetreatVersion>();
  if (!ver) redirect("/moderate");
  const { data: r } = await db.from("retreats").select("*, host:hosts(*)").eq("id", ver.retreat_id).single<Retreat & { host: Host }>();
  const back = `/moderate/retreats/${ver.retreat_id}`;
  if (ownCase(v, r!.host.user_id)) redirect(`${back}?error=own`);
  // The host may have changed or withdrawn it while this page was open: never publish something nobody has read.
  if (ver.status !== "in_review" || (ver.submitted_at ?? "") !== s(f, "submitted_at")) redirect(`${back}?error=changed`);
  if (decision !== "approve" && !note) redirect(`${back}?error=note`);
  if (decision === "approve" && r!.host.verification_status !== "verified" && !r!.host.is_sample) redirect(`${back}?error=unverified`);
  if (decision === "approve" && unticked(f, "pictures", "listing").length) redirect(`${back}?error=checks`);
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
  await staffDid(v, { entity: "retreat", id: r!.id, action: decision === "approve" || decision === "reject" ? decision : "changes", label: ver.content.title, hostId: r!.host_id, note, changes: decision === "approve" ? [{ what: "Moderator list", from: "", to: "Every point ticked" }] : [] });
  redirect(`/moderate?done=${decision}`);
}

/** Manage any listing: send remarks back (keep live or unpublish), republish, or delete (archive). */
export async function manageListing(f: FormData) {
  const v = await requireArea("retreats");
  const id = s(f, "retreat_id"), decision = s(f, "decision"), note = s(f, "note");
  const db = admin();
  const { data: r } = await db.from("retreats").select("*, host:hosts(*)").eq("id", id).single<Retreat & { host: Host }>();
  if (!r) redirect("/moderate/retreats");
  const back = `/moderate/retreats/${id}`;
  if (ownCase(v, r.host.user_id)) redirect(`${back}?error=own`);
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
  await staffDid(v, { entity: "retreat", id, action: decision, label: r.title, hostId: r.host_id, note: [note, ...items.map((i) => `${i.label}: ${i.note}`)].filter(Boolean).join(" | ") });
  redirect(`${back}?done=${decision}`);
}

/** The certificate on the host's own teacher page is marked as checked, by its exact name. With several listed we can't tell which one it was. */
async function tickCertificate(hostId: string) {
  const db = admin(), { data: h } = await db.from("hosts").select("user_id").eq("id", hostId).maybeSingle<{ user_id: string | null }>();
  if (!h?.user_id) return;
  const { data: t } = await db.from("teachers").select("id, certifications").eq("host_id", hostId).eq("user_id", h.user_id).maybeSingle<{ id: string; certifications: { name: string }[] | null }>();
  if (t?.certifications?.length === 1) await db.from("teachers").update({ certifications: [{ ...t.certifications[0], verified: true }] }).eq("id", t.id);
}

/** Pass or fail one verification check. */
export async function checkVerification(f: FormData) {
  const v = await requireArea("hosts");
  const id = s(f, "id"), decision = s(f, "decision"), note = s(f, "note", 500), expires = s(f, "expires_at", 10) || null;
  const db = admin();
  const { data: ver } = await db.from("verifications").select("host_id, type, host:hosts(name)").eq("id", id).single();
  if (!ver) redirect("/moderate/hosts");
  if (await isOwnHost(v, ver.host_id)) redirect(`/moderate/hosts/${ver.host_id}?error=own`);
  if (decision === "fail" && !note) redirect(`/moderate/hosts/${ver.host_id}?error=note`);
  await db.from("verifications").update({ status: decision === "pass" ? "passed" : "failed", note: note || null, checked_by: v.id, checked_at: new Date().toISOString(), ...(expires ? { expires_at: expires } : {}) }).eq("id", id);
  const status = await recomputeHostStatus(ver.host_id);
  if (ver.type === "certificate" && decision === "pass") await tickCertificate(ver.host_id);
  await staffDid(v, { entity: "host", id: ver.host_id, action: `${ver.type}_${decision === "pass" ? "pass" : "fail"}`, label: (ver.host as unknown as { name: string } | null)?.name, hostId: ver.host_id, note });
  if (decision === "fail") await notify.host(await hostEmail(ver.host_id), "Please check your verification", p(`We couldn’t pass your ${ver.type.replaceAll("_", " ")} check: ${esc(note)}`), "/host/verification", "Open verification");
  if (status === "verified") await notify.host(await hostEmail(ver.host_id), "You’re verified", p("All checks passed. Your listings can now be approved and go live."), "/host", "Open your dashboard");
  redirect(`/moderate/hosts/${ver.host_id}?saved=1`);
}

/** Record a venue call that happened (creates the check if the host hasn't requested one). */
export async function recordVenueCall(f: FormData) {
  const v = await requireArea("hosts");
  const hostId = s(f, "host_id");
  const db = admin();
  if (await isOwnHost(v, hostId)) redirect(`/moderate/hosts/${hostId}?error=own`);
  const row = { status: "passed", note: s(f, "note", 500) || "Video call done", checked_by: v.id, checked_at: new Date().toISOString() };
  // Close the host's open request, so it leaves the queue.
  const { data: asked } = await db.from("verifications").update(row).eq("host_id", hostId).eq("type", "venue_call").in("status", ["requested", "pending"]).select("id");
  if (!asked?.length) await db.from("verifications").insert({ ...row, host_id: hostId, type: "venue_call" });
  await recomputeHostStatus(hostId);
  const { data: h } = await db.from("hosts").select("name").eq("id", hostId).maybeSingle();
  await staffDid(v, { entity: "host", id: hostId, action: "venue_call_pass", label: h?.name, hostId, note: s(f, "note", 500) });
  redirect(`/moderate/hosts/${hostId}?saved=1`);
}

/** Trust level; suspend or reinstate. What a host pays us (commission) is for admins only. */
export async function updateHost(f: FormData) {
  const v = await requireArea("hosts");
  const id = s(f, "id"), action = s(f, "action"), note = s(f, "note", 1000);
  const db = admin();
  const { data: was } = await db.from("hosts").select("name, user_id, commission_rate, referral_commission_rate, founding_host, trust_status, verification_status").eq("id", id).maybeSingle<Host>();
  if (!was) redirect("/moderate/hosts");
  if (ownCase(v, was.user_id)) redirect(`/moderate/hosts/${id}?error=own`);
  let changes: Change[] = [];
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
    const now = {
      ...(isAdmin(v) ? { commission_rate: pct("commission"), referral_commission_rate: pct("referral") } : {}),
      founding_host: f.get("founding") === "on",
      ...(["new", "standard", "trusted"].includes(trust) ? { trust_status: trust } : {}),
    };
    await db.from("hosts").update(now).eq("id", id);
    const rate = (x: number | null | undefined) => (x == null ? "Standard rate" : `${Math.round(Number(x) * 1000) / 10}%`);
    changes = [
      ...("commission_rate" in now ? [...change("Commission", rate(was.commission_rate), rate(now.commission_rate)), ...change("Referral commission", rate(was.referral_commission_rate), rate(now.referral_commission_rate))] : []),
      ...compare(was, now, [["founding_host", "Founding host"], ["trust_status", "Trust level"]]),
    ];
    if (!changes.length) redirect(`/moderate/hosts/${id}?saved=1`);
  }
  await staffDid(v, { entity: "host", id, action: action === "suspend" || action === "reinstate" ? action : "update", label: was.name, hostId: id, note: action === "suspend" ? note : null, changes });
  redirect(`/moderate/hosts/${id}?saved=1`);
}

export async function holdBooking(f: FormData) {
  const v = await requireArea("bookings");
  const id = s(f, "id"), hold = f.get("hold") === "1", reason = s(f, "reason", 500);
  // Moderators can put money on hold; only an admin can release it.
  if (!hold && !isAdmin(v)) redirect("/moderate/bookings?error=admin");
  if (hold && !reason) redirect("/moderate/bookings?error=reason");
  const { data: b } = await admin().from("bookings").update({ on_hold: hold, hold_reason: hold ? reason : null }).eq("id", id).select("ref, host_id").maybeSingle();
  if (b) await staffDid(v, { entity: "booking", id, action: hold ? "hold" : "release_hold", label: b.ref, hostId: b.host_id, note: reason });
  redirect(`/moderate/bookings?done=${hold ? "held" : "released"}`);
}

export async function moderatorCancel(f: FormData) {
  const v = await requireArea("bookings");
  // Cancelling with a full refund moves money: admins only.
  if (!isAdmin(v)) redirect("/moderate/bookings?error=admin");
  const id = s(f, "id"), reason = s(f, "reason", 500);
  if (!reason) redirect("/moderate/bookings?error=reason");
  if (s(f, "confirm_word", 20).toUpperCase() !== "CANCEL") redirect("/moderate/bookings?error=word");
  const b = await loadBooking({ id });
  if (!b) redirect("/moderate/bookings");
  try { await cancelBooking(b, "moderator", reason); } catch (e) { redirect(`/moderate/bookings?error=${say((e as Error).message)}`); }
  await staffDid(v, { entity: "booking", id, action: "cancel_full_refund", label: b.ref, hostId: b.host_id, note: reason });
  redirect("/moderate/bookings?done=cancelled");
}

export async function moderateCommunity(f: FormData) {
  const v = await requireArea("community");
  const table = s(f, "kind") === "answer" ? "community_answers" : "community_posts";
  const status = s(f, "status");
  if (!["live", "removed"].includes(status)) redirect("/moderate/community");
  const db = admin();
  const { data: was } = await db.from(table).select("status").eq("id", s(f, "id")).maybeSingle<{ status: string }>();
  await db.from(table).update({ status }).eq("id", s(f, "id"));
  const { data: item } = table === "community_posts" ? await db.from(table).select("id, title").eq("id", s(f, "id")).maybeSingle() : await db.from(table).select("post_id, body").eq("id", s(f, "id")).maybeSingle();
  const it = item as { id?: string; title?: string; post_id?: string; body?: string } | null;
  await staffDid(v, { entity: table, id: s(f, "id"), action: status, label: it?.title ?? it?.body?.slice(0, 120), link: it?.id ?? it?.post_id ? `/community/${it?.id ?? it?.post_id}` : undefined, changes: change("Shown on the site", was?.status === "live", status === "live") });
  // The person who asked hears about an answer once it can be read.
  if (table === "community_answers" && status === "live" && was?.status === "flagged") {
    const { data: a } = await db.from("community_answers").select("author_id, post:community_posts!community_answers_post_id_fkey(id, title, author_id, author:profiles!community_posts_author_id_fkey(email))").eq("id", s(f, "id")).maybeSingle();
    const post = a?.post as unknown as { id: string; title: string; author_id: string; author: { email: string } } | undefined;
    if (post && post.author_id !== a!.author_id) await notify.newAnswer(post.author.email, post.title, post.id);
  }
  redirect("/moderate/community?done=1");
}

const ARTICLE = [["title", "Title"], ["excerpt", "Short intro"], ["body", "Text"], ["cover_url", "Cover picture"], ["kind", "Type"], ["author_name", "Author"], ["featured", "Featured"], ["status", "Status"]] as const;
export async function saveArticle(f: FormData) {
  const v = await requireArea("magazine");
  const id = s(f, "id");
  const title = s(f, "title", 200);
  if (title.length < 5) redirect(`/moderate/magazine${id ? `?edit=${id}` : "?new=1"}&error=1`);
  const publish = f.get("status") === "published", cover = s(f, "cover_upload", 600) || s(f, "cover_url", 500) || null;
  if (!teamPicture(cover)) redirect(`/moderate/magazine${id ? `?edit=${id}` : "?new=1"}&error=picture`);
  const row = {
    title, excerpt: s(f, "excerpt", 400) || null, body: s(f, "body", 50000), cover_url: cover, kind: s(f, "kind") || "story",
    author_name: s(f, "author_name", 120) || null, host_id: s(f, "host_id") || null, featured: f.get("featured") === "on", status: publish ? "published" : "draft",
  };
  const db = admin();
  let articleId = id, changes: Change[] = [];
  if (id) {
    const { data: old } = await db.from("articles").select("*").eq("id", id).single();
    changes = compare(old, row, ARTICLE);
    await db.from("articles").update({ ...row, published_at: publish ? old?.published_at ?? new Date().toISOString() : old?.published_at ?? null }).eq("id", id);
  } else {
    const { data: made } = await db.from("articles").insert({ ...row, slug: `${slugify(title)}-${Date.now().toString(36).slice(-4)}`, published_at: publish ? new Date().toISOString() : null }).select("id").single();
    articleId = made?.id ?? "";
  }
  await staffDid(v, { entity: "article", id: articleId, action: publish ? "publish" : "save", label: title, changes });
  redirect("/moderate/magazine?saved=1");
}

/** Journal list: publish or unpublish one article. */
export async function setArticleStatus(f: FormData) {
  const v = await requireArea("magazine");
  const id = s(f, "id"), publish = f.get("publish") === "1";
  const db = admin();
  const { data: a } = await db.from("articles").select("title, published_at").eq("id", id).single();
  if (!a) redirect("/moderate/magazine");
  await db.from("articles").update({ status: publish ? "published" : "draft", published_at: publish ? a.published_at ?? new Date().toISOString() : a.published_at }).eq("id", id);
  await staffDid(v, { entity: "article", id, action: publish ? "publish" : "unpublish", label: a.title });
  redirect(`/moderate/magazine?saved=${publish ? "published" : "unpublished"}`);
}

export async function reviewMerch(f: FormData) {
  const v = await requireArea("magazine");
  const status = s(f, "decision") === "live" ? "live" : "draft";
  const { data: m } = await admin().from("merch_designs").update({ status, ...(status === "draft" ? { host_approved: false } : {}) }).eq("id", s(f, "id")).select("host_id, host:hosts(name)").maybeSingle();
  if (m) await staffDid(v, { entity: "merch", id: s(f, "id"), action: status, label: (m.host as unknown as { name: string } | null)?.name, hostId: m.host_id });
  redirect("/moderate/merch?done=1");
}

export async function markContact(f: FormData) {
  const v = await requireArea("messages");
  const status = f.get("status") === "new" ? "new" : "handled";
  const { data: m } = await admin().from("contact_messages").update({ status }).eq("id", s(f, "id")).select("topic").maybeSingle();
  // The topic only: who wrote in stays in the inbox.
  const report = m?.topic === REPORT_TOPIC;
  if (m) await staffDid(v, { entity: report ? "report" : "contact", id: s(f, "id"), action: status, note: report ? null : `Topic: ${m.topic}` });
  redirect(report ? "/moderate/reports?done=1" : "/moderate/contact");
}

/** Give, change or take away staff access. Admins only. */
export async function setRole(f: FormData) {
  const v = await requireAdmin();
  const email = s(f, "email", 200).toLowerCase(), role = s(f, "role", 20);
  if (!["moderator", "admin", "guest"].includes(role)) redirect("/moderate/team");
  const db = admin();
  const { data: target } = await db.from("profiles").select("id, email, first_name, last_name, roles, staff_areas").eq("email", email).maybeSingle();
  if (!target) redirect("/moderate/team?error=nouser");
  const back = `/moderate/team?error=`;
  // The demo admin is open to anyone while demo logins are on: it must never hand out real access.
  if (isDemoEmail(v.email) && !isDemoEmail(email)) redirect(`${back}demo`);
  if (target.id === v.id) redirect(`${back}self`);
  const areas = role === "moderator" ? [...new Set(f.getAll("areas").filter(isArea))] : [];
  if (role === "moderator" && !areas.length) redirect(`${back}areas`);
  const roles = new Set<Role>(target.roles as Role[]);
  roles.delete("moderator"); roles.delete("admin");
  if (role !== "guest") roles.add(role as Role);
  const before = accessText(target.roles, target.staff_areas), after = accessText([...roles], areas);
  if (before === after) redirect("/moderate/team?saved=1");
  const { error } = await db.from("profiles").update({ roles: [...roles], staff_areas: areas }).eq("id", target.id);
  if (error) { console.error(error); redirect(`${back}save`); }
  await staffDid(v, { entity: "profile", id: target.id, action: `role_${role}`, label: [target.first_name, target.last_name].filter(Boolean).join(" ") || target.email, changes: change("Access", before, after) });
  if (role !== "guest" && !(target.roles as Role[]).includes(role as Role)) await notify.host(target.email, `You’re now ${role === "admin" ? "an admin" : "a moderator"} on FindYogaRetreats`, p(`Your access is: ${esc(after)}.`) + p("We keep a record of what staff and hosts change on the site: who, what and when."), "/moderate", "Open the staff pages");
  redirect("/moderate/team?saved=1");
}

/** For someone who has lost their phone: they set up two-step login again at their next sign-in. Admins only. */
export async function resetTwoStep(f: FormData) {
  const v = await requireAdmin(), id = s(f, "id", 40), db = admin();
  const { data: t } = await db.from("profiles").select("id, email, first_name, last_name").eq("id", id).maybeSingle<{ id: string; email: string; first_name: string | null; last_name: string | null }>();
  if (!t) redirect("/moderate/team");
  if (t.id === v.id) redirect("/moderate/team?error=self");
  const { data, error } = await db.auth.admin.mfa.listFactors({ userId: t.id });
  const done = error ? [error] : (await Promise.all(data.factors.map((x) => db.auth.admin.mfa.deleteFactor({ id: x.id, userId: t.id })))).map((r) => r.error).filter(Boolean);
  if (done.length) { console.error("[two-step]", done); redirect("/moderate/team?error=save"); }
  await staffDid(v, { entity: "profile", id: t.id, action: "two_step_reset", label: [t.first_name, t.last_name].filter(Boolean).join(" ") || t.email });
  await notify.host(t.email, "Your two-step login was reset", p("An admin has reset the two-step login on your FindYogaRetreats staff account. You’ll set it up again on your phone the next time you sign in.") + p("If you didn’t ask for this, tell an admin and change your password."), "/signin", "Sign in");
  redirect("/moderate/team?saved=1");
}
