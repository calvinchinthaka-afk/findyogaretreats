import { photo } from "@/lib/photo.ts";
import { AskEmily } from "@/components/AskEmily";
import type { Metadata } from "next";
import { JsonLd, SITE, breadcrumb, webPage } from "@/components/JsonLd";
import { notFound, permanentRedirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { ArticleBody, ArticleFaqs, ShortAnswer, KIND_LABEL } from "@/components/Article";
import { parseArticle, otherSlug, isExampleStory, plain } from "@/lib/article.ts";
import { describe, shared, withBrand } from "@/lib/seo.ts";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
import { getViewer, staffCan } from "@/lib/auth";
import { SaveButton } from "@/components/SaveButton";
import { ShareButton } from "@/components/ShareButton";
import { COUNTRY_PAGES, mentions, theCountry } from "@/lib/destinations.ts";

type Props = { params: Promise<{ slug: string }> };
type A = { id: string; slug: string; title: string; excerpt: string | null; body: string; cover_url: string | null; kind: string; author_name: string | null; status: string; published_at: string | null;
  host: { name: string; slug: string } | null; retreat: { title: string; slug: string } | null };

async function load(slug: string) {
  if (!isConfigured.supabase()) return null;
  const find = async (x: string) => (await admin().from("articles").select("*, host:hosts(name, slug), retreat:retreats(title, slug)").eq("slug", x).maybeSingle<A>()).data;
  const other = otherSlug(slug);
  return (await find(slug)) ?? (other ? await find(other) : null);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await load((await params).slug);
  if (!a || a.status !== "published") return {};
  const p = parseArticle(a.body);
  const description = describe([a.excerpt, a.excerpt && a.excerpt.length > 90 ? null : p.answer ? plain(p.answer).split(/(?<=[.!?]) /)[0] : p.text.split(/(?<=[.!?]) /)[0]]);
  return { title: withBrand(a.title), description, openGraph: shared({ type: "article", title: a.title, description, images: [a.cover_url], publishedTime: a.published_at ?? undefined, modifiedTime: p.updated ?? undefined }), alternates: { canonical: `/journal/${a.slug}` },
    ...(isExampleStory(a) ? { robots: { index: false } } : {}) };
}

const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const a = await load(slug);
  if (!a) notFound();
  if (a.status !== "published" && !staffCan(await getViewer(), "magazine")) notFound();
  if (a.slug !== slug) permanentRedirect(`/journal/${a.slug}`);
  const p = parseArticle(a.body);
  const updated = p.updated && a.published_at && p.updated > a.published_at.slice(0, 10) ? p.updated : null;
  const example = isExampleStory(a);
  const team = !a.author_name || /findyogaretreats/i.test(a.author_name);
  const at = `${SITE}/journal/${a.slug}`;
  const { data: more } = await admin().from("articles").select("slug, title, kind").eq("status", "published").neq("slug", a.slug).order("published_at", { ascending: false }).limit(12);
  const related = ((more ?? []) as { slug: string; title: string; kind: string }[]).filter((x) => !isExampleStory(x)).slice(0, 3);
  const places = COUNTRY_PAGES.filter((c) => mentions(c, `${a.title} ${a.excerpt ?? ""}`)).slice(0, 2);
  const jsonLd = [
    { "@type": a.kind === "sponsored" ? "AdvertiserContentArticle" : "Article", "@id": `${at}#article`, mainEntityOfPage: { "@id": `${at}#webpage` }, inLanguage: "en-GB", headline: a.title, description: a.excerpt ?? undefined, image: a.cover_url ?? undefined,
      datePublished: a.published_at, dateModified: updated ?? a.published_at, author: team ? { "@id": `${SITE}/#organization` } : { "@type": "Person", name: a.author_name }, publisher: { "@id": `${SITE}/#organization` },
      ...(a.host ? { about: { "@type": "Organization", name: a.host.name, url: `${SITE}/hosts/${a.host.slug}` } } : {}) },
    ...(p.faqs.length ? [{ "@type": "FAQPage", "@id": `${at}#faq`, isPartOf: { "@id": `${at}#webpage` }, mainEntity: [...(p.question && p.answer ? [{ q: p.question, a: p.answer }] : []), ...p.faqs].map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: plain(f.a) } })) }] : []),
  ];
  return (
    <Shell nav="journal">
      {!example && <JsonLd data={[breadcrumb(`/journal/${a.slug}`, [["Journal", "/journal"], [a.title, `/journal/${a.slug}`]]),
        webPage(`/journal/${a.slug}`, { name: a.title, description: a.excerpt ?? undefined, image: a.cover_url ?? undefined, mainEntity: `${at}#article` }), ...jsonLd]} />}
      <main className="wrap app-page" style={{ maxWidth: 780 }}>
        <a className="link-arrow small" href="/journal">← Journal</a>
        <p className="eyebrow mt-1">{KIND_LABEL[a.kind]}{a.kind === "sponsored" ? " · Paid partnership" : ""}</p>
        <h1>{a.title}</h1>
        {a.excerpt && <p className="lede">{a.excerpt}</p>}
        <p className="article-dates"><span>By {a.author_name ?? "the FindYogaRetreats team"}</span>{a.published_at ? <span>Published <time dateTime={a.published_at.slice(0, 10)}>{day(a.published_at)}</time></span> : <span>Draft</span>}{updated && <span>Updated <time dateTime={updated}>{day(updated)}</time></span>}</p>
        <div className="r-actions article-actions"><SaveButton kind="article" id={a.id} name={a.title} />{a.status === "published" && <ShareButton url={`/journal/${a.slug}`} title={a.title} image={a.cover_url} className="" icon />}</div>
        {example && <p className="example-note"><b>This is an example story.</b> It shows how the Journal will look. The people in it aren’t real.</p>}
        {a.cover_url && <img className="article-cover" {...photo(a.cover_url, "(max-width: 780px) 94vw, 740px", "16:9")} alt={p.coverAlt ?? `Photo for “${a.title}”`} fetchPriority="high" />}
        <ShortAnswer a={p} />
        <ArticleBody a={p} />
        <ArticleFaqs a={p} />
        {(a.host || a.retreat) && <div className="panel mt-3 row between"><b>{a.retreat ? a.retreat.title : a.host!.name}</b>
          <a className="btn btn-dark btn-sm" href={a.retreat ? `/retreats/${a.retreat.slug}` : `/hosts/${a.host!.slug}`}>{a.retreat ? "See the retreat" : "Meet the host"}</a></div>}
        {related.length > 0 && <nav className="mt-3" aria-label="More from the Journal"><h2 style={{ fontSize: 24 }}>Read next</h2><ul className="link-list">{related.map((x) => <li key={x.slug}><a href={`/journal/${x.slug}`}>{x.title}</a></li>)}{places.map((c) => <li key={c.slug}><a href={`/destinations/${c.slug}`}>Yoga retreats in {theCountry(c.name)}</a></li>)}<li><a href="/search">Find a yoga retreat</a></li></ul></nav>}
      </main>
      <AskEmily band title="Ask Emily" lede="Have a question after reading? Emily can answer it, and find retreats that match."
          suggestions={["What should I pack for a retreat?", "Best time to go to Bali", "A first retreat for a beginner", "Silent retreats in Asia"]}
          placeholder="Ask Emily a question about retreats…" />
    </Shell>
  );
}
