import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { RetreatCard } from "@/components/RetreatCard";
import { Icon } from "@/components/Icon";
import { searchRetreats } from "@/lib/retreats";

export const metadata: Metadata = { title: "Find a yoga retreat | FindYogaRetreats", description: "Search yoga retreats by place, month, style and price. Real prices and cancellation terms on every listing." };

type SP = Promise<Record<string, string | undefined>>;

export default async function Search({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const filters = { q: sp.q, level: sp.level, month: sp.month, sort: sp.sort, maxPrice: sp.max ? Number(sp.max) : undefined, style: sp.style };
  const list = await searchRetreats(filters);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + i);
    return { v: d.toISOString().slice(0, 7), label: d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) };
  });
  return (
    <Shell nav="search">
      <main className="wrap app-page">
        <h1>Find your retreat</h1>
        <p className="muted" style={{ marginBottom: 24 }}>Every price includes everything listed. Every cancellation policy is shown in full before you pay.</p>
        <form className="search-form" method="get">
          <div className="fld q"><label htmlFor="q">Where or what</label><input id="q" name="q" defaultValue={sp.q} placeholder="Bali, yin, silent…" /></div>
          <div className="fld"><label htmlFor="month">Month</label>
            <select id="month" name="month" defaultValue={sp.month ?? ""}><option value="">Any time</option>{months.map((m) => <option key={m.v} value={m.v}>{m.label}</option>)}</select></div>
          <div className="fld"><label htmlFor="level">Level</label>
            <select id="level" name="level" defaultValue={sp.level ?? ""}><option value="">Any level</option><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></div>
          <div className="fld"><label htmlFor="max">Max price (£)</label><input id="max" name="max" type="number" min={0} step={50} defaultValue={sp.max} /></div>
          <div className="fld"><label htmlFor="sort">Sort</label>
            <select id="sort" name="sort" defaultValue={sp.sort ?? ""}><option value="">Newest</option><option value="soonest">Soonest start</option><option value="price">Lowest price</option></select></div>
          <button className="btn btn-primary" type="submit"><Icon name="search" /> Search</button>
        </form>
        {list.length ? (
          <>
            <p className="small muted" style={{ marginBottom: 16 }}>{list.length} retreat{list.length === 1 ? "" : "s"}</p>
            <div className="cards">{list.map((r) => <RetreatCard key={r.id} r={r} />)}</div>
          </>
        ) : (
          <div className="empty">
            <div className="ico-circle"><Icon name="search" /></div>
            <h3>No retreats match yet</h3>
            <p>Try fewer filters, or tell us what you’re looking for and we’ll help you find it.</p>
            <a className="btn btn-dark" href="/contact">Ask our team</a>
          </div>
        )}
      </main>
    </Shell>
  );
}
