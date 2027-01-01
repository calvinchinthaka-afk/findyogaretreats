"use server";
import { teamPicture } from "@/lib/picture-check.ts";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { requireArea } from "@/lib/auth";
import { staffDid } from "@/lib/record";
import { change, compare, type Change } from "@/lib/activity.ts";
import { sendEmail, sendMany, p as para, button } from "@/lib/email";
import { env } from "@/lib/env";
import { esc, money } from "@/lib/format";
import type { Viewer } from "@/lib/auth";
import type { PageContent, PageLayout } from "@/lib/magazine";

/** One line in the activity log about an issue, by its number and title. */
async function issueDid(v: Viewer, id: string, action: "create" | "edit" | "publish" | "unpublish", changes: Change[] = []) {
  const { data: i } = await admin().from("magazine_issues").select("number, title").eq("id", id).maybeSingle();
  if (i) await staffDid(v, { entity: "issue", id, action, label: `Issue ${i.number}: ${i.title}`, changes, merge: action === "edit" });
}
const s = (f: FormData, k: string, max = 4000) => String(f.get(k) ?? "").trim().slice(0, max);

export async function createIssue(f: FormData) {
  const v = await requireArea("magazine");
  const db = admin();
  const { data: last } = await db.from("magazine_issues").select("number").order("number", { ascending: false }).limit(1).maybeSingle();
  const number = (last?.number ?? 0) + 1;
  const { data } = await db.from("magazine_issues").insert({ number, slug: `issue-${number}`, title: s(f, "title", 80) || `Issue ${number}` }).select("id").single();
  // Every issue starts with a cover, contents and back cover.
  await db.from("magazine_pages").insert([
    { issue_id: data!.id, position: 0, layout: "cover", content: { coverlines: [] } },
    { issue_id: data!.id, position: 1, layout: "contents", content: { title: "From the editor", body: "", by: "The FindYogaRetreats team" } },
    { issue_id: data!.id, position: 2, layout: "back", content: { kicker: "Next issue", title: "Find your retreat", body: "Honest prices, refunds in plain numbers and hosts we’ve checked." } },
  ]);
  await issueDid(v, data!.id, "create");
  redirect(`/moderate/issues/${data!.id}`);
}

export async function saveIssue(f: FormData) {
  const v = await requireArea("magazine");
  const id = s(f, "id"), cover = s(f, "cover_upload", 600) || s(f, "cover_url", 500) || null;
  if (!teamPicture(cover)) redirect(`/moderate/issues/${id}?error=picture`);
  const row = { title: s(f, "title", 80), description: s(f, "description", 400) || null, cover_url: cover };
  const { data: was } = await admin().from("magazine_issues").select("title, description, cover_url").eq("id", id).maybeSingle();
  await admin().from("magazine_issues").update(row).eq("id", id);
  const changes = compare(was, row, [["title", "Title"], ["description", "Description"], ["cover_url", "Cover picture"]]);
  if (changes.length) await issueDid(v, id, "edit", changes);
  redirect(`/moderate/issues/${id}?saved=1`);
}

export async function setPdf(f: FormData) {
  const v = await requireArea("magazine");
  const id = s(f, "id"), url = s(f, "pdf_url", 600);
  const remove = f.get("intent") === "remove";
  if (!remove && (!url || !teamPicture(url))) redirect(`/moderate/issues/${id}?error=pdf`);
  await admin().from("magazine_issues").update({ pdf_url: remove ? null : url }).eq("id", id);
  await issueDid(v, id, "edit", [{ what: "PDF", from: "", to: remove ? "Taken off" : "New file added" }]);
  redirect(`/moderate/issues/${id}?saved=pdf`);
}

/** Moves a page to `to`, shifting the others (positions stay 0..n-1). */
async function movePage(issueId: string, pageId: string, to: number) {
  const db = admin();
  const { data } = await db.from("magazine_pages").select("id, position").eq("issue_id", issueId).order("position");
  const order = (data ?? []).map((x) => x.id).filter((x) => x !== pageId);
  order.splice(Math.max(0, Math.min(to, order.length)), 0, pageId);
  // Two passes avoid clashing with the unique (issue, position) rule.
  for (const [i, pid] of order.entries()) await db.from("magazine_pages").update({ position: 1000 + i }).eq("id", pid);
  for (const [i, pid] of order.entries()) await db.from("magazine_pages").update({ position: i }).eq("id", pid);
}

export async function addPage(f: FormData) {
  const v = await requireArea("magazine");
  const issueId = s(f, "issue_id");
  const layout = s(f, "layout") as PageLayout;
  const db = admin();
  const { data: pages } = await db.from("magazine_pages").select("id, layout, position").eq("issue_id", issueId).order("position");
  const back = (pages ?? []).find((x) => x.layout === "back");
  const { data } = await db.from("magazine_pages").insert({ issue_id: issueId, position: 1000, layout, content: {} }).select("id").single();
  await movePage(issueId, data!.id, back ? back.position : (pages ?? []).length);   // new pages go before the back cover
  await issueDid(v, issueId, "edit", [{ what: `New ${layout} page`, from: "", to: "Added" }]);
  redirect(`/moderate/issues/${issueId}#p-${data!.id}`);
}

const PAGE = [["kicker", "small heading"], ["title", "title"], ["standfirst", "intro"], ["body", "text"], ["image", "picture"], ["caption", "caption"], ["quote", "quote"], ["by", "signed by"], ["items", "list"], ["link", "link"], ["link_label", "link text"], ["coverlines", "cover lines"]] as const;
export async function savePage(f: FormData) {
  const v = await requireArea("magazine");
  const issueId = s(f, "issue_id"), id = s(f, "id");
  const db = admin();
  if (f.get("intent") === "delete") {
    const { data: gone } = await db.from("magazine_pages").delete().eq("id", id).select("position, layout").maybeSingle();
    if (gone) await issueDid(v, issueId, "edit", [{ what: `Page ${gone.position + 1} (${gone.layout})`, from: "In the issue", to: "Deleted" }]);
    const { data } = await db.from("magazine_pages").select("id").eq("issue_id", issueId).order("position");
    if (data?.[0]) await movePage(issueId, data[0].id, 0);
    redirect(`/moderate/issues/${issueId}?saved=1`);
  }
  const image = s(f, "image_upload", 600) || s(f, "image", 600) || undefined;
  if (!teamPicture(image)) redirect(`/moderate/issues/${issueId}?error=picture#p-${id}`);
  const lines = (k: string) => s(f, k).split("\n").map((x) => x.trim()).filter(Boolean);
  const content: PageContent = {
    kicker: s(f, "kicker", 80) || undefined, title: s(f, "title", 160) || undefined, standfirst: s(f, "standfirst", 300) || undefined,
    body: s(f, "body") || undefined, image, caption: s(f, "caption", 200) || undefined,
    quote: s(f, "quote", 600) || undefined, by: s(f, "by", 120) || undefined, items: lines("items").length ? lines("items") : undefined,
    link: s(f, "link", 400) || undefined, link_label: s(f, "link_label", 60) || undefined,
    coverlines: lines("coverlines").length ? lines("coverlines").map((l) => { const [title, ...text] = l.split("|"); return { title: title.trim(), text: text.join("|").trim() }; }) : undefined,
  };
  const { data: was } = await db.from("magazine_pages").select("position, layout, content").eq("id", id).maybeSingle();
  await db.from("magazine_pages").update({
    content, host_id: s(f, "host_id") || null, article_id: s(f, "article_id") || null, ad_id: s(f, "ad_id") || null,
  }).eq("id", id);
  const to = Number(f.get("position"));
  if (Number.isFinite(to)) await movePage(issueId, id, to);
  if (was) {
    const name = `Page ${was.position + 1} (${was.layout})`;
    const changes = [...compare(was.content as object, { ...Object.fromEntries(Object.keys((was.content as object) ?? {}).map((k) => [k, undefined])), ...content }, PAGE.map(([k, l]) => [k, `${name}: ${l}`] as const)),
      ...(Number.isFinite(to) ? change(`${name}: place in the issue`, was.position + 1, to + 1) : [])];
    if (changes.length) await issueDid(v, issueId, "edit", changes);
  }
  redirect(`/moderate/issues/${issueId}?saved=1#p-${id}`);
}

/** Publish: the issue goes live, its booked adverts go live, featured hosts and subscribers are emailed. */
export async function publishIssue(f: FormData) {
  const v = await requireArea("magazine");
  const id = s(f, "id");
  const db = admin();
  const { data: issue } = await db.from("magazine_issues").select("*").eq("id", id).single();
  if (!issue) redirect("/moderate/issues");
  if (f.get("intent") === "unpublish") {
    await db.from("magazine_issues").update({ status: "draft" }).eq("id", id);
    await issueDid(v, id, "unpublish");
    redirect(`/moderate/issues/${id}?saved=unpublished`);
  }
  const first = !issue.published_at;
  await db.from("magazine_issues").update({ status: "published", published_at: issue.published_at ?? new Date().toISOString() }).eq("id", id);
  const { data: pages } = await db.from("magazine_pages").select("ad_id, host:hosts(name, user_id)").eq("issue_id", id);
  const adIds = (pages ?? []).map((x) => x.ad_id).filter(Boolean) as string[];
  if (adIds.length) await db.from("magazine_ads").update({ status: "live", issue_id: id }).in("id", adIds);
  if (first) {
    const url = `${env.siteUrl}/magazine/${issue.slug}`;
    for (const h of (pages ?? []).map((x) => x.host as unknown as { name: string; user_id: string | null } | null).filter((x): x is { name: string; user_id: string } => !!x?.user_id)) {
      const { data: prof } = await db.from("profiles").select("email").eq("id", h.user_id).single();
      if (prof) await sendEmail(prof.email, `You’re in Slow Miles`, para(`Good news: ${esc(h.name)} is featured in Issue ${issue.number}. Your profile and retreats now show an “As seen in Slow Miles” badge.`) + button(url, "Read the issue"));
    }
    const { data: subs } = await db.from("newsletter_subscribers").select("id, email").is("unsubscribed_at", null).limit(5000);
    const missed = await sendMany((subs ?? []).map((x) => ({ to: x.email as string, subject: `New: Slow Miles, Issue ${issue.number}`, html: para(`Issue ${issue.number} (${esc(issue.title)}) is out. Read it online or download the PDF.`) + button(url, "Read the new issue") + para(`<small>You signed up for our newsletter. <a href="${env.siteUrl}/unsubscribe?id=${x.id}">Unsubscribe</a></small>`) })));
    if (missed) console.error(`[issue ${issue.number}] ${missed} subscriber emails were not accepted`);
  }
  await issueDid(v, id, "publish");
  redirect(`/moderate/issues/${id}?saved=published`);
}

export async function saveAd(f: FormData) {
  const v = await requireArea("magazine");
  const id = s(f, "id");
  const status = s(f, "status");
  const price = s(f, "price"), image = s(f, "image_upload", 600) || s(f, "image_url", 600) || null;
  if (!teamPicture(image)) redirect(`/moderate/ads?error=picture#ad-${id}`);
  const row = {
    status: ["enquiry", "booked", "ready", "live", "declined"].includes(status) ? status : "enquiry",
    headline: s(f, "headline", 120) || null, body: s(f, "body", 600) || null, image_url: image,
    link_url: s(f, "link_url", 400) || null, issue_id: s(f, "issue_id") || null, notes: s(f, "notes", 2000) || null,
    price_pence: price ? Math.round(Number(price) * 100) : null,
  };
  const { data: was } = await admin().from("magazine_ads").select("*").eq("id", id).maybeSingle();
  if (!was) redirect("/moderate/ads");
  await admin().from("magazine_ads").update(row).eq("id", id);
  const pounds = (x: number | null) => (x == null ? "" : money(x));
  const changes = [...compare(was, row, [["status", "Status"], ["headline", "Headline"], ["body", "Text"], ["image_url", "Artwork"], ["link_url", "Link"], ["notes", "Notes"]], ["notes"]), ...change("Price", pounds(was.price_pence), pounds(row.price_pence)),
    ...((was.issue_id ?? null) !== row.issue_id ? [{ what: "Issue", from: was.issue_id ? "Set" : "", to: row.issue_id ? "Changed" : "" }] : [])];
  if (changes.length) await staffDid(v, { entity: "ad", id, action: "edit", label: was.advertiser, changes });
  redirect(`/moderate/ads?saved=1#ad-${id}`);
}
