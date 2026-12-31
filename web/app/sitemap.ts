import type { MetadataRoute } from "next";
import { CONTENT_PAGES, readContent } from "@/lib/content";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
import { SITE } from "@/components/JsonLd";
import { isExampleStory, parseArticle } from "@/lib/article.ts";
import { onlyPublic } from "@/lib/teachers";
import { COUNTRY_PAGES, mentions } from "@/lib/destinations.ts";

export const dynamic = "force-dynamic";

// A last-changed date is given only where we really know it.
// Public, indexable pages only (sign-in, accounts, bookings and dashboards are noindex).
const PRIVATE_CONTENT = new Set(["match"]); // quiz results

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE}/search`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE}/teachers`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE}/community`, changeFrequency: "daily", priority: 0.7 },
    { url: `${SITE}/magazine`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE}/journal`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE}/for-hosts`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE}/contact`, changeFrequency: "yearly", priority: 0.4 },
    ...CONTENT_PAGES.filter((p) => !PRIVATE_CONTENT.has(p)).map((p) => ({ url: `${SITE}/${p}`, ...(readContent(p)?.updated ? { lastModified: readContent(p)!.updated! } : {}), changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
  if (!isConfigured.supabase()) return entries;
  const db = admin();
  const [r, h, t, a, c, m] = await Promise.all([
    db.from("retreats").select("slug, updated_at, country, host:hosts!inner(verification_status, is_sample)").eq("status", "live").eq("is_sample", false),
    db.from("hosts").select("slug, created_at").eq("verification_status", "verified").eq("is_sample", false),
    db.from("teachers").select("slug, created_at, host_id, is_sample"),
    db.from("articles").select("slug, kind, title, excerpt, body, published_at").eq("status", "published"),
    db.from("community_posts").select("id, created_at").eq("status", "live").limit(5000),
    db.from("magazine_issues").select("slug, published_at").eq("status", "published"),
  ]);
  const places = new Set<string>(); // countries with a real retreat
  for (const x of (r.data ?? []) as unknown as { slug: string; updated_at: string; country: string | null; host: { verification_status: string; is_sample: boolean } }[]) {
    if (x.host.verification_status === "verified" && !x.host.is_sample && x.country) places.add(x.country);
    if (x.host.verification_status === "verified" && !x.host.is_sample) entries.push({ url: `${SITE}/retreats/${x.slug}`, lastModified: x.updated_at, changeFrequency: "weekly", priority: 0.8 });
  }
  for (const x of h.data ?? []) entries.push({ url: `${SITE}/hosts/${x.slug}`, lastModified: x.created_at, priority: 0.6 });
  for (const x of (await onlyPublic(t.data ?? [])).filter((x) => !x.is_sample)) entries.push({ url: `${SITE}/teachers/${x.slug}`, lastModified: x.created_at, priority: 0.5 });
  for (const x of a.data ?? []) if (!isExampleStory(x)) entries.push({ url: `${SITE}/journal/${x.slug}`, lastModified: parseArticle(x.body).updated ?? x.published_at ?? undefined, priority: 0.6 });
  // A country page is listed once it has a real retreat or guide on it, the same rule the page itself uses.
  const guides = (a.data ?? []).filter((x) => !isExampleStory(x)).map((x) => `${x.title} ${x.excerpt ?? ""}`);
  for (const x of COUNTRY_PAGES) if (places.has(x.name) || guides.some((g) => mentions(x, g))) entries.push({ url: `${SITE}/destinations/${x.slug}`, changeFrequency: "weekly", priority: 0.7 });
  for (const x of m.data ?? []) entries.push({ url: `${SITE}/magazine/${x.slug}`, lastModified: x.published_at ?? undefined, priority: 0.6 });
  entries.push({ url: `${SITE}/magazine/advertise`, priority: 0.4 });
  for (const x of c.data ?? []) entries.push({ url: `${SITE}/community/${x.id}`, lastModified: x.created_at, priority: 0.4 });
  return entries;
}
