import { single } from "@/lib/params";
import type { Metadata } from "next";
import { JsonLd, SITE, breadcrumb, webPage, itemList } from "@/components/JsonLd";
import { Shell } from "@/components/Shell";
import { RetreatCard } from "@/components/RetreatCard";
import { Icon } from "@/components/Icon";
import { searchRetreats, searchChoices, searchTypes, LENGTHS, LEVELS } from "@/lib/retreats";
import { resolveMonth } from "@/lib/places.ts";
import { countryByName, theCountry } from "@/lib/destinations.ts";
import { bestFits, parseFit } from "@/lib/match.ts";
import { WatchSearch } from "@/components/WatchSearch";
import { CurrencyPicker } from "@/components/Currency";
import { cleanSearch } from "@/lib/saved-search.ts";
import { RetreatMap } from "@/components/RetreatMap";

export const metadata: Metadata = { title: "Find a Yoga Retreat: Search by Place, Date and Budget", description: "Search yoga retreats by country, type, month, level and budget. Every listing shows the full price per person, the deposit and what you get back if you cancel.", alternates: { canonical: "/search" } };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function Search({ searchParams }: { searchParams: SP }) {
  const sp = single(await searchParams);
  const month = resolveMonth(sp.month), fit = parseFit(sp.fit);
  const [found, types, { styles, diets }] = await Promise.all([fit ? searchRetreats({}, 300) : searchRetreats({ q: sp.q, type: sp.type, month, sort: sp.sort, maxPrice: sp.max ? Number(sp.max) : undefined, level: sp.level, length: sp.length, style: sp.style, diet: sp.food }), searchTypes(sp.type), searchChoices(sp.style, sp.food)]);
  const fits = fit ? bestFits(found, fit) : [];
  const list = fit ? fits.map((x) => x.r) : found;
  const country = countryByName(sp.q), onMap = sp.view === "map" && !fit;
  const other = new URLSearchParams(Object.entries(sp).filter(([k, x]) => x && k !== "view" && k !== "watch") as [string, string][]);
  if (!onMap) other.set("view", "map");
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
        <CurrencyPicker id="searchCurrency" />
        <form className="search-form" method="get">
          {onMap && <input type="hidden" name="view" value="map" />}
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
          <div className="fld"><label htmlFor="style">Yoga style</label>
            <select id="style" name="style" defaultValue={styles.find((x) => x.toLowerCase() === sp.style?.toLowerCase()) ?? ""}><option value="">Any style</option>{styles.map((x) => <option key={x} value={x}>{x}</option>)}</select></div>
          <div className="fld"><label htmlFor="food">Food</label>
            <select id="food" name="food" defaultValue={diets.find((x) => x.toLowerCase() === sp.food?.toLowerCase()) ?? ""}><option value="">Any food</option>{diets.map((x) => <option key={x} value={x}>{x}</option>)}</select></div>
          <div className="fld"><label htmlFor="sort">Sort</label>
            <select id="sort" name="sort" defaultValue={sp.sort ?? ""}><option value="">Recommended</option><option value="soonest">Soonest start</option><option value="price">Lowest price</option></select></div>
          <button className="btn btn-primary" type="submit"><Icon name="search" /> Search</button>
        </form>
        {!fit && <WatchSearch query={cleanSearch(sp)} said={sp.watch} />}
        {country && <p style={{ margin: "-8px 0 20px" }}><a className="link-arrow" href={`/destinations/${country.slug}`}>Our guide to yoga retreats in {theCountry(country.name)}</a></p>}
        {list.length ? (
          <>
            {sp.food && <p className="small muted" style={{ margin: "-8px 0 16px" }}>Hosts tell us which food they can cook. If you have an allergy, ask the host before you book.</p>}
            <form id="compareForm" action="/compare" method="get" className="row between" style={{ marginBottom: 16 }}>
              <p className="small muted" style={{ margin: 0 }}>{list.length} retreat{list.length === 1 ? "" : "s"} · rankings are never paid for</p>
              <span className="row" style={{ gap: 8 }}>
                {!fit && <a className="btn btn-outline btn-sm" href={`/search${other.size ? `?${other}` : ""}`}><Icon name={onMap ? "menu" : "pin"} /> {onMap ? "Show as a list" : "Show on a map"}</a>}
                <button className="btn btn-outline btn-sm" type="submit"><Icon name="compare" /> Compare ticked (up to 3)</button>
              </span>
            </form>
            {onMap ? <RetreatMap list={list} /> : <><h2 className="visually-hidden">Retreats</h2>
            <div className="cards">{list.map((r) => <RetreatCard key={r.id} r={r} compare fits={fits.find((x) => x.r.id === r.id)?.reasons} />)}</div></>}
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
