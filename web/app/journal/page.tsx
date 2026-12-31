import { photo, CARD } from "@/lib/photo.ts";
import { AskEmily } from "@/components/AskEmily";
import { SaveButton } from "@/components/SaveButton";
import type { Metadata } from "next";
import { JsonLd, SITE, breadcrumb, webPage, itemList } from "@/components/JsonLd";
import { Shell } from "@/components/Shell";
import { KIND_LABEL } from "@/components/Article";
import { isExampleStory, parseArticle } from "@/lib/article.ts";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Yoga Retreat Guides and Advice | FindYogaRetreats Journal", alternates: { canonical: "/journal" }, description: "Clear guides to yoga retreats: what to expect on your first one, what to pack, the best time to visit each place, and answers to common questions." };

type A = { id: string; slug: string; title: string; excerpt: string | null; cover_url: string | null; kind: string; author_name: string | null; published_at: string; featured: boolean; body: string };

export default async function Journal({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  let list: A[] = [];
  if (isConfigured.supabase()) {
    let q = admin().from("articles").select("id, slug, title, excerpt, cover_url, kind, author_name, published_at, featured, body").eq("status", "published").order("published_at", { ascending: false }).limit(60);
    if (sp.kind && KIND_LABEL[sp.kind]) q = q.eq("kind", sp.kind);
    list = ((await q).data ?? []) as A[];
  }
  // Real guides first; example stories about invented people come last and say so.
  list = [...list.filter((a) => !isExampleStory(a)), ...list.filter(isExampleStory)];
  const real = list.filter((a) => !isExampleStory(a));
  const label = (a: A) => (isExampleStory(a) ? "Example story" : KIND_LABEL[a.kind]);
  const alt = (a: A) => parseArticle(a.body).coverAlt ?? `Photo for “${a.title}”`;
  const lead = real.find((a) => a.featured) ?? list[0];
  const rest = list.filter((a) => a !== lead);
  return (
    <Shell nav="journal">
      <JsonLd data={[breadcrumb("/journal", [["Journal", "/journal"]]), webPage("/journal", { type: "CollectionPage", name: "The Journal", description: "Guides and advice about yoga retreats." }),
        ...(real.length ? [itemList("/journal", "Journal articles", real.map((a) => ({ name: a.title, url: `/journal/${a.slug}` })))] : [])]} />
      <main className="wrap app-page">
        <p className="eyebrow">The Journal</p>
        <h1>Yoga retreat guides and advice</h1>
        <p className="muted">Straight answers for choosing, booking and enjoying a retreat. For long reads, <a href="/magazine" style={{ textDecoration: "underline" }}>read the Magazine</a>.</p>
        <div className="chips" style={{ margin: "16px 0 24px" }}>
          <a className={`chip${!sp.kind ? " on" : ""}`} href="/journal">All</a>
          {Object.entries(KIND_LABEL).filter(([k]) => k !== "sponsored").map(([k, l]) => <a key={k} className={`chip${sp.kind === k ? " on" : ""}`} href={`/journal?kind=${k}`}>{l}</a>)}
        </div>
        {lead && (
          <a className="mag-lead" href={`/journal/${lead.slug}`}>
            {lead.cover_url && <img {...photo(lead.cover_url, "(max-width: 900px) 94vw, 640px")} alt={alt(lead)} />}
            <div><span className="badge">{label(lead)}</span><h2>{lead.title}</h2><p>{lead.excerpt}</p><small className="muted">{lead.author_name} · {new Date(lead.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</small></div>
          </a>
        )}
        {rest.length > 0 && <h2 className="mt-3" style={{ fontSize: 26 }}>More stories</h2>}
        <div className="cards mt-1">{rest.map((a) => (
          <article key={a.slug} className="card">
            <div className="card-media">{a.cover_url && <img {...photo(a.cover_url, CARD, "4:3")} alt={alt(a)} loading="lazy" />}<span className="card-badge">{label(a)}</span><SaveButton kind="article" id={a.id} name={a.title} round /></div>
            <div className="card-body"><h3><a href={`/journal/${a.slug}`}>{a.title}</a></h3><p className="small muted">{a.excerpt}</p></div>
          </article>
        ))}</div>
        {!list.length && <p className="muted">Nothing here yet. Try another topic.</p>}
        <div className="panel mt-3 row between"><div><h2 style={{ margin: 0, fontSize: 22 }}>The quarterly Magazine</h2><p className="muted" style={{ margin: 0 }}>Our long reads as a page-turning magazine. Read online or download.</p></div><a className="btn btn-dark" href="/magazine">Read the Magazine</a></div>
      </main>
      <AskEmily band title="Ask Emily" lede="Have a question after reading? Emily can answer it, and find retreats that match."
          suggestions={["What should I pack for a retreat?", "Best time to go to Bali", "A first retreat for a beginner", "Silent retreats in Asia"]}
          placeholder="Ask Emily a question about retreats…" />
    </Shell>
  );
}
