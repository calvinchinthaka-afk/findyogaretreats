import type { Metadata } from "next";
import { JsonLd, SITE, breadcrumb, webPage, itemList } from "@/components/JsonLd";
import { Shell } from "@/components/Shell";
import { KIND_LABEL } from "@/components/Article";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "The FindYogaRetreats Magazine: Yoga Retreat Stories", alternates: { canonical: "/magazine" }, description: "Teacher spotlights, guest stories, destination guides and beginner advice from the world of yoga retreats." };

type A = { slug: string; title: string; excerpt: string | null; cover_url: string | null; kind: string; author_name: string | null; published_at: string; featured: boolean };

export default async function Magazine({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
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
    <Shell nav="magazine">
      <JsonLd data={[breadcrumb("/magazine", [["Magazine", "/magazine"]]), webPage("/magazine", { type: "CollectionPage", name: "The FindYogaRetreats Magazine", description: "Teacher spotlights, guest stories, destination guides and beginner advice." }),
        ...(list.length ? [itemList("/magazine", "Magazine stories", list.map((a) => ({ name: a.title, url: `/magazine/${a.slug}` })))] : [])]} />
      <main className="wrap app-page">
        <p className="eyebrow">The Magazine</p>
        <h1>Stories from the mat and the road</h1>
        <div className="chips" style={{ margin: "16px 0 24px" }}>
          <a className={`chip${!sp.kind ? " on" : ""}`} href="/magazine">All</a>
          {Object.entries(KIND_LABEL).filter(([k]) => k !== "sponsored").map(([k, l]) => <a key={k} className={`chip${sp.kind === k ? " on" : ""}`} href={`/magazine?kind=${k}`}>{l}</a>)}
        </div>
        {lead && (
          <a className="mag-lead" href={`/magazine/${lead.slug}`}>
            {lead.cover_url && <img src={lead.cover_url} alt="" />}
            <div><span className="badge">{KIND_LABEL[lead.kind]}</span><h2>{lead.title}</h2><p>{lead.excerpt}</p><small className="muted">{lead.author_name} · {new Date(lead.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</small></div>
          </a>
        )}
        {rest.length > 0 && <h2 className="mt-3" style={{ fontSize: 26 }}>More stories</h2>}
        <div className="cards mt-1">{rest.map((a) => (
          <article key={a.slug} className="card">
            <div className="card-media">{a.cover_url && <img src={a.cover_url} alt="" loading="lazy" />}<span className="card-badge">{KIND_LABEL[a.kind]}</span></div>
            <div className="card-body"><h3><a href={`/magazine/${a.slug}`}>{a.title}</a></h3><p className="small muted">{a.excerpt}</p></div>
          </article>
        ))}</div>
        {!list.length && <p className="muted">The first issue is on its way.</p>}
        <div className="panel mt-3 row between"><div><h2 style={{ margin: 0, fontSize: 22 }}>Get the quarterly edition</h2><p className="muted" style={{ margin: 0 }}>The best stories as a downloadable magazine, four times a year.</p></div><a className="btn btn-dark" href="/account/settings">Sign up</a></div>
      </main>
    </Shell>
  );
}
