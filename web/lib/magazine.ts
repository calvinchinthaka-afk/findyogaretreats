import "server-only";
import { cache } from "react";
import { admin } from "./supabase/server";
import { isConfigured } from "./env";

export type PageLayout = "cover" | "contents" | "feature" | "photo" | "quote" | "list" | "ad" | "back";
export interface PageContent {
  kicker?: string; title?: string; standfirst?: string; body?: string; image?: string; caption?: string;
  quote?: string; by?: string; items?: string[]; link?: string; link_label?: string; coverlines?: { title: string; text: string }[];
}
export interface MagAd { id: string; advertiser: string; headline: string | null; body: string | null; image_url: string | null; link_url: string | null; size: string; status: string }
export interface MagPage { id: string; position: number; layout: PageLayout; content: PageContent; host_id: string | null; article_id: string | null; ad: MagAd | null;
  host: { name: string; slug: string } | null; article: { slug: string } | null }
export interface Issue { id: string; number: number; slug: string; title: string; description: string | null; cover_url: string | null; status: string; pdf_url: string | null; downloads: number; published_at: string | null }

export const LAYOUTS: Record<PageLayout, string> = {
  cover: "Cover", contents: "Contents", feature: "Feature (text)", photo: "Full-page photo", quote: "Big quote",
  list: "List", ad: "Advertisement", back: "Back cover",
};

export async function publishedIssues(): Promise<Issue[]> {
  if (!isConfigured.supabase()) return [];
  const { data } = await admin().from("magazine_issues").select("*").eq("status", "published").order("number", { ascending: false });
  return (data ?? []) as Issue[];
}

export const loadIssue = cache(async (slug: string, includeDrafts = false): Promise<{ issue: Issue; pages: MagPage[] } | null> => {
  if (!isConfigured.supabase()) return null;
  let q = admin().from("magazine_issues").select("*").eq("slug", slug);
  if (!includeDrafts) q = q.eq("status", "published");
  const { data: issue } = await q.maybeSingle<Issue>();
  if (!issue) return null;
  const { data } = await admin().from("magazine_pages")
    .select("*, ad:magazine_ads(id, advertiser, headline, body, image_url, link_url, size, status), host:hosts(name, slug), article:articles(slug)")
    .eq("issue_id", issue.id).order("position");
  return { issue, pages: (data ?? []) as MagPage[] };
});

/** Hosts featured in a published issue, for the "As seen in" badge. */
export async function featuredIn(hostId: string): Promise<{ number: number; slug: string; title: string } | null> {
  if (!isConfigured.supabase()) return null;
  const { data } = await admin().from("magazine_featured_hosts").select("number, slug, title").eq("host_id", hostId).order("number", { ascending: false }).limit(1).maybeSingle();
  return data ?? null;
}
