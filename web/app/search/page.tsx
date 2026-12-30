import { single } from "@/lib/params";
import type { Metadata } from "next";
import { JsonLd, SITE, breadcrumb, webPage, itemList } from "@/components/JsonLd";
import { Shell } from "@/components/Shell";
import { RetreatCard } from "@/components/RetreatCard";
import { Icon } from "@/components/Icon";
import { searchRetreats, searchTypes, LENGTHS, LEVELS } from "@/lib/retreats";
import { getViewer } from "@/lib/auth";
import { resolveMonth } from "@/lib/places.ts";
import { bestFits, parseFit } from "@/lib/match.ts";
import { admin } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Find a Yoga Retreat: Search by Place, Date and Budget", description: "Search yoga retreats by country, type, month, level and budget. Every listing shows the full price per person, the deposit and what you get back if you cancel.", alternates: { canonical: "/search" } };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function Search({ searchParams }: { searchParams: SP }) {
  const sp = single(await searchParams);
  const month = resolveMonth(sp.month), fit = parseFit(sp.fit);
  const [found, v, types] = await Promise.all([fit ? searchRetreats({}, 300) : searchRetreats({ q: sp.q, type: sp.type, month, sort: sp.sort, maxPrice: sp.max ? Number(sp.max) : undefined, level: sp.level, length: sp.length }), getViewer(), searchTypes(sp.type)]);
  const fits = fit ? bestFits(found, fit) : [];
  const list = fit ? fits.map((x) => x.r) : found;
  const saved = new Set<string>();
  if (v) ((await admin().from("wishlist_items").select("retreat_id").eq("user_id", v.id)).data ?? []).forEach((x) => saved.add(x.retreat_id));
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + i + 1);
    return { v: d.toISOString().slice(0, 7), label: d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) };
  });
  return (
    <Shell nav="search">
      <JsonLd data={[breadcrumb("/search", [["Find a retreat", "/search"]]), webPage("/search", { type: "SearchResultsPage", name: "Find a yoga retreat", description: "Search yoga retreats by destination, type, month and budget." }),
        itemList("/search", "Yoga retreats", list.slice(0, 30).map((r) => ({ name: r.title, url: `/retreats/${r.slug}` })))]} />
      <main className="wrap app-page">
        <h1>{fit ? "Your matches" : "Find a yoga retreat"}</h1>
        {fit && <p style={{ marginBottom: 12 }}>{list.length ? "Closest to your five answers first. The green tags show what fits." : "Nothing fits all your answers yet."} <a href="/match" style={{ textDecoration: "underline" }}>Take the quiz again</a> or change the search below.</p>}
        <p className="muted" style={{ marginBottom: 24 }}>Prices per person in pounds, including everything listed. Every cancellation policy shown in pounds before you pay.</p>
        <form className="search-form" method="get">
          <div className="fld q"><label htmlFor="q">Destination</label><input id="q" name="q" defaultValue={sp.q} placeholder="Bali, Portugal, Greece…" /></div>
          <div className="fld"><label htmlFor="type">Retreat type</label>
            <select id="type" name="type" defaultValue={sp.type ?? ""}><option value="">Any type</option>{types.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="fld"><label htmlFor="month">Month</label>
            <select id="month" name="month" defaultValue={month ?? ""}><option value="">Any time</option>{months.map((m) => <option key={m.v} value={m.v}>{m.label}</option>)}</select></div>
          <div className="fld"><label htmlFor="max">Budget pp (£)</label>
            <select id="max" name="max" defaultValue={sp.max ?? ""}><option value="">Any budget</option>{[500, 750, 1000, 1500, 2000, 3000].map((n) => <option key={n} value={n}>Up to £{n.toLocaleString("en-GB")}</option>)}</select></div>
          <div className="fld"><label htmlFor="level">Level</label>
            <select id="level" name="level" defaultValue={sp.level ?? ""}><option value="">Any level</option>{Object.entries(LEVELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="fld"><label htmlFor="length">Length</label>
            <select id="length" name="length" defaultValue={sp.length ?? ""}><option value="">Any length</option>{Object.entries(LENGTHS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="fld"><label htmlFor="sort">Sort</label>
            <select id="sort" name="sort" defaultValue={sp.sort ?? ""}><option value="">Recommended</option><option value="soonest">Soonest start</option><option value="price">Lowest price</option></select></div>
          <button className="btn btn-primary" type="submit"><Icon name="search" /> Search</button>
        </form>
        {list.length ? (
          <>
            <form id="compareForm" action="/compare" method="get" className="row between" style={{ marginBottom: 16 }}>
              <p className="small muted" style={{ margin: 0 }}>{list.length} retreat{list.length === 1 ? "" : "s"} · rankings are never paid for</p>
              <button className="btn btn-outline btn-sm" type="submit"><Icon name="compare" /> Compare ticked (up to 3)</button>
            </form>
            <h2 className="visually-hidden">Retreats</h2>
            <div className="cards">{list.map((r) => <RetreatCard key={r.id} r={r} saved={saved.has(r.id)} compare fits={fits.find((x) => x.r.id === r.id)?.reasons} />)}</div>
          </>
        ) : (
          <div className="empty">
            <div className="ico-circle"><Icon name="search" /></div>
            <h2>No retreats match yet</h2>
            <p>Try fewer filters, or ask the community where to go.</p>
            <a className="btn btn-outline" href="/search">Clear filters</a>
            <a className="btn btn-dark" href="/community">Ask the community</a>
          </div>
        )}
      </main>
    </Shell>
  );
}
