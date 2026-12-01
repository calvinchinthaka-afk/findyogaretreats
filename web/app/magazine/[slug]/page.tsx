import type { Metadata } from "next";
import { JsonLd, SITE, breadcrumb, webPage, itemList } from "@/components/JsonLd";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { ArticleBody, KIND_LABEL } from "@/components/Article";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
import { getViewer, isModerator } from "@/lib/auth";
import { env } from "@/lib/env";

type Props = { params: Promise<{ slug: string }> };
type A = { id: string; slug: string; title: string; excerpt: string | null; body: string; cover_url: string | null; kind: string; author_name: string | null; status: string; published_at: string | null;
  host: { name: string; slug: string } | null; retreat: { title: string; slug: string } | null };

async function load(slug: string) {
  if (!isConfigured.supabase()) return null;
  const { data } = await admin().from("articles").select("*, host:hosts(name, slug), retreat:retreats(title, slug)").eq("slug", slug).maybeSingle<A>();
  return data;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await load((await params).slug);
  return a ? { title: `${a.title} | FindYogaRetreats Magazine`, description: a.excerpt ?? undefined, openGraph: { images: a.cover_url ? [a.cover_url] : [] }, alternates: { canonical: `/magazine/${a.slug}` } } : {};
}

export default async function ArticlePage({ params }: Props) {
  const a = await load((await params).slug);
  if (!a) notFound();
  if (a.status !== "published" && !isModerator(await getViewer())) notFound();
  const jsonLd = { "@type": a.kind === "sponsored" ? "AdvertiserContentArticle" : "Article", "@id": `${SITE}/magazine/${a.slug}#article`, mainEntityOfPage: { "@id": `${SITE}/magazine/${a.slug}#webpage` }, inLanguage: "en-GB", headline: a.title, description: a.excerpt ?? undefined, image: a.cover_url ?? undefined, datePublished: a.published_at, author: { "@type": "Person", name: a.author_name ?? "FindYogaRetreats" }, publisher: { "@id": `${SITE}/#organization` }, ...(a.host ? { about: { "@type": "Organization", name: a.host.name, url: `${SITE}/hosts/${a.host.slug}` } } : {}) };
  return (
    <Shell nav="magazine">
      <JsonLd data={[breadcrumb(`/magazine/${a.slug}`, [["Magazine", "/magazine"], [a.title, `/magazine/${a.slug}`]]),
        webPage(`/magazine/${a.slug}`, { name: a.title, description: a.excerpt ?? undefined, image: a.cover_url ?? undefined, mainEntity: `${SITE}/magazine/${a.slug}#article` }), jsonLd]} />
      <main className="wrap app-page" style={{ maxWidth: 780 }}>
        <a className="link-arrow small" href="/magazine">← Magazine</a>
        <p className="eyebrow mt-1">{KIND_LABEL[a.kind]}{a.kind === "sponsored" ? " · Paid partnership" : ""}</p>
        <h1>{a.title}</h1>
        {a.excerpt && <p className="lede">{a.excerpt}</p>}
        <p className="small muted">{a.author_name}{a.published_at ? ` · ${new Date(a.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}` : " · Draft"}</p>
        {a.cover_url && <img className="article-cover" src={a.cover_url} alt="" />}
        <ArticleBody body={a.body} />
        {(a.host || a.retreat) && <div className="panel mt-3 row between"><b>{a.retreat ? a.retreat.title : a.host!.name}</b>
          <a className="btn btn-dark btn-sm" href={a.retreat ? `/retreats/${a.retreat.slug}` : `/hosts/${a.host!.slug}`}>{a.retreat ? "See the retreat" : "Meet the host"}</a></div>}
      </main>
    </Shell>
  );
}
