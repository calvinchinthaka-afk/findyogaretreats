"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { admin } from "@/lib/supabase/server";
import { moderatorEmails } from "@/lib/auth";
import { notify } from "@/lib/emails";
import { sendEmail, p } from "@/lib/email";
import { tooMany } from "@/lib/flood";

/** Download the PDF edition: the reader leaves an email and agrees to receive future issues. */
export async function downloadIssue(f: FormData) {
  const slug = String(f.get("slug") ?? "");
  const email = z.string().trim().toLowerCase().email().safeParse(f.get("email"));
  const back = `/magazine/${slug}`;
  if (!email.success) redirect(`${back}?download=email#download`);
  if (f.get("consent") !== "on") redirect(`${back}?download=consent#download`);
  const db = admin();
  const { data: issue } = await db.from("magazine_issues").select("id, slug, pdf_url, downloads").eq("slug", slug).eq("status", "published").maybeSingle();
  if (!issue) redirect("/magazine");
  await db.from("newsletter_subscribers").upsert({ email: email.data, source: `magazine:${slug}`, unsubscribed_at: null }, { onConflict: "email" });
  await db.from("magazine_issues").update({ downloads: issue.downloads + 1 }).eq("id", issue.id);
  redirect(issue.pdf_url ?? `/magazine/${slug}/print`);
}

const Enquiry = z.object({
  advertiser: z.string().trim().min(2).max(120), contact_name: z.string().trim().max(120).optional(),
  contact_email: z.string().trim().toLowerCase().max(200).email(), website: z.string().trim().max(200).optional(),
  size: z.enum(["full", "half", "inside_cover", "back_cover"]), wanted_issue: z.string().max(60).optional(),
  message: z.string().trim().max(3000).optional(), website_hp: z.string().max(0).optional(),
});

/** "Advertise in the magazine" form. Goes to the moderators' ads desk. */
export async function sendAdEnquiry(f: FormData) {
  const raw = Object.fromEntries(f) as Record<string, string>;
  const parsed = Enquiry.safeParse(raw);
  if (!parsed.success) redirect("/magazine/advertise?error=1#enquire");
  const d = parsed.data;
  if (await tooMany("advert", d.contact_email)) redirect("/magazine/advertise?error=busy#enquire");
  await admin().from("magazine_ads").insert({
    advertiser: d.advertiser, contact_name: d.contact_name || null, contact_email: d.contact_email, website: d.website || null,
    size: d.size, wanted_issue: d.wanted_issue || null, message: d.message || null,
  });
  await notify.moderators(await moderatorEmails("magazine"), `Magazine ad enquiry: ${d.advertiser}`, "/moderate/ads", "A new advertising enquiry for the magazine.");
  await sendEmail(d.contact_email, "Thanks for your interest in advertising", p("Thanks for getting in touch about advertising in Slow Miles. We’ll reply with our media pack and rates within two working days."));
  redirect("/magazine/advertise?sent=1#enquire");
}
