import { AskEmily } from "@/components/AskEmily";
import type { Metadata } from "next";
import { JsonLd, SITE, breadcrumb, webPage, itemList } from "@/components/JsonLd";
import { Shell } from "@/components/Shell";
import { KIND_LABEL } from "@/components/Article";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "The Journal: Yoga Retreat Guides and Stories", alternates: { canonical: "/journal" }, description: "Weekly guides, teacher spotlights, guest stories and beginner advice about yoga retreats, from the FindYogaRetreats team." };

type A = { slug: string; title: string; excerpt: string | null; cover_url: string | null; kind: string; author_name: string | null; published_at: string; featured: boolean };

export default async function Journal({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  let list: A[] = [];
  if (isConfigured.supabase()) {
    let q = admin().from("articles").select("slug, title, excerpt, cover_url, kind, author_name, published_at, featured").eq("status", "published").order("published_at", { ascending: false }).limit(60);
    if (sp.kind && KIND_LABEL[sp.kind]) q = q.eq("kind", sp.kind);
    list = ((await q).data ?? []) as A[];
  }
  const lead = list.find((a) => a.featured) ?? list[0];
  const rest = list.filter((a) => a !== lead);
  return (
    <Shell nav="journal">
      <JsonLd data={[breadcrumb("/journal", [["Journal", "/journal"]]), webPage("/journal", { type: "CollectionPage", name: "The Journal", description: "Weekly guides, spotlights and stories about yoga retreats." }),
        ...(list.length ? [itemList("/journal", "Journal articles", list.map((a) => ({ name: a.title, url: `/journal/${a.slug}` })))] : [])]} />
      <main className="wrap app-page">
        <p className="eyebrow">The Journal</p>
        <h1>Stories from the mat and the road</h1>
        <p className="muted">Weekly guides and stories. For long reads, <a href="/magazine" style={{ textDecoration: "underline" }}>read the Magazine</a>.</p>
        <div className="chips" style={{ margin: "16px 0 24px" }}>
          <a className={`chip${!sp.kind ? " on" : ""}`} href="/journal">All</a>
          {Object.entries(KIND_LABEL).filter(([k]) => k !== "sponsored").map(([k, l]) => <a key={k} className={`chip${sp.kind === k ? " on" : ""}`} href={`/journal?kind=${k}`}>{l}</a>)}
        </div>
        {lead && (
          <a className="mag-lead" href={`/journal/${lead.slug}`}>
            {lead.cover_url && <img src={lead.cover_url} alt="" />}
            <div><span className="badge">{KIND_LABEL[lead.kind]}</span><h2>{lead.title}</h2><p>{lead.excerpt}</p><small className="muted">{lead.author_name} · {new Date(lead.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</small></div>
          </a>
        )}
        {rest.length > 0 && <h2 className="mt-3" style={{ fontSize: 26 }}>More stories</h2>}
        <div className="cards mt-1">{rest.map((a) => (
          <article key={a.slug} className="card">
            <div className="card-media">{a.cover_url && <img src={a.cover_url} alt="" loading="lazy" />}<span className="card-badge">{KIND_LABEL[a.kind]}</span></div>
            <div className="card-body"><h3><a href={`/journal/${a.slug}`}>{a.title}</a></h3><p className="small muted">{a.excerpt}</p></div>
          </article>
        ))}</div>
        {!list.length && <p className="muted">The first issue is on its way.</p>}
        <div className="panel mt-3 row between"><div><h2 style={{ margin: 0, fontSize: 22 }}>The quarterly Magazine</h2><p className="muted" style={{ margin: 0 }}>Our long reads as a page-turning magazine, four times a year. Read online or download.</p></div><a className="btn btn-dark" href="/magazine">Read the Magazine</a></div>
      </main>
      <AskEmily band title="Ask Emily" lede="Have a question after reading? Emily can answer it, and find retreats that match."
          suggestions={["What should I pack for a retreat?", "Best time to go to Bali", "A first retreat for a beginner", "Silent retreats in Asia"]}
          placeholder="Ask Emily a question about retreats…" />
    </Shell>
  );
}
