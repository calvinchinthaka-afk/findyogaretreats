import type { Metadata } from "next";
import { JsonLd, SITE, breadcrumb, webPage, itemList } from "@/components/JsonLd";
import { Shell } from "@/components/Shell";
import { RetreatCard } from "@/components/RetreatCard";
import { Icon } from "@/components/Icon";
import { searchRetreats, TYPE_LABEL } from "@/lib/retreats";
import { getViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Find a yoga retreat | FindYogaRetreats", description: "Search yoga retreats by destination, type, month and budget. Real prices and cancellation terms in pounds on every listing.", alternates: { canonical: "/search" } };

type SP = Promise<Record<string, string | undefined>>;

export default async function Search({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const list = await searchRetreats({ q: sp.q, type: sp.type, month: sp.month, sort: sp.sort, maxPrice: sp.max ? Number(sp.max) : undefined, level: sp.level });
  const v = await getViewer();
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
        <h1>Find your retreat</h1>
        <p className="muted" style={{ marginBottom: 24 }}>Prices per person in pounds, including everything listed. Every cancellation policy shown in pounds before you pay.</p>
        <form className="search-form" method="get">
          <div className="fld q"><label htmlFor="q">Destination</label><input id="q" name="q" defaultValue={sp.q} placeholder="Bali, Portugal, Greece…" /></div>
          <div className="fld"><label htmlFor="type">Retreat type</label>
            <select id="type" name="type" defaultValue={sp.type ?? ""}><option value="">Any type</option>{Object.entries(TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="fld"><label htmlFor="month">Month</label>
            <select id="month" name="month" defaultValue={sp.month ?? ""}><option value="">Any time</option>{months.map((m) => <option key={m.v} value={m.v}>{m.label}</option>)}</select></div>
          <div className="fld"><label htmlFor="max">Budget pp (£)</label>
            <select id="max" name="max" defaultValue={sp.max ?? ""}><option value="">Any budget</option>{[500, 750, 1000, 1500, 2000, 3000].map((n) => <option key={n} value={n}>Up to £{n.toLocaleString("en-GB")}</option>)}</select></div>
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
            <div className="cards">{list.map((r) => <RetreatCard key={r.id} r={r} saved={saved.has(r.id)} compare />)}</div>
          </>
        ) : (
          <div className="empty">
            <div className="ico-circle"><Icon name="search" /></div>
            <h2>No retreats match yet</h2>
            <p>Try fewer filters, or ask the community where to go.</p>
            <a className="btn btn-dark" href="/community">Ask the community</a>
          </div>
        )}
      </main>
    </Shell>
  );
}
