import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { photo } from "@/lib/photo.ts";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { RetreatCard } from "@/components/RetreatCard";
import { TeacherCard } from "@/components/TeacherCard";
import { ArticleCard } from "@/components/ArticleCard";
import { ShareButton } from "@/components/ShareButton";
import { AskEmily } from "@/components/AskEmily";
import { JsonLd, breadcrumb, itemList, webPage } from "@/components/JsonLd";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
import { countryCounts, fromPrice, searchRetreats, TYPE_LABEL } from "@/lib/retreats";
import { listTeachers } from "@/lib/teachers";
import { isExampleStory } from "@/lib/article.ts";
import { COUNTRY_PAGES, countryBySlug, countryWords, mentions, theCountry, travelAdvice, type Country } from "@/lib/destinations.ts";
import { tileFor } from "@/lib/destination-tiles";
import { longDate, money } from "@/lib/format";
import { describe, withBrand } from "@/lib/seo.ts";

type Props = { params: Promise<{ country: string }> };
type Guide = { id: string; slug: string; title: string; excerpt: string | null; cover_url: string | null; kind: string };
type Question = { id: string; title: string; answers: { count: number }[] };

/** Everything on the page comes from what is really on the site today. */
const load = cache(async (c: Country) => {
  const like = (cols: string[]) => cols.flatMap((col) => countryWords(c).map((w) => `${col}.ilike.%${w}%`)).join(",");
  const db = isConfigured.supabase() ? admin() : null;
  const [retreats, teachers, guides, questions] = await Promise.all([
    searchRetreats({ country: c.name, sort: "soonest" }, 60),
    listTeachers({ country: c.name }, 12),
    db ? db.from("articles").select("id, slug, title, excerpt, cover_url, kind, body").eq("status", "published").or(like(["title", "excerpt"])).order("published_at", { ascending: false }).limit(24).then(({ data }) => ((data ?? []) as (Guide & { body: string })[]).filter((a) => !isExampleStory(a) && mentions(c, `${a.title} ${a.excerpt ?? ""}`)).slice(0, 3)) : [],
    db ? db.from("community_posts").select("id, title, body, answers:community_answers!community_answers_post_id_fkey(count)").eq("status", "live").eq("answers.status", "live").or(like(["title", "body"])).order("created_at", { ascending: false }).limit(30).then(({ data }) => ((data ?? []) as unknown as (Question & { body: string | null })[]).filter((x) => mentions(c, `${x.title} ${x.body ?? ""}`)).slice(0, 5)) : [],
  ]);
  return { retreats, teachers, guides, questions };
});

const list = (xs: string[]) => (xs.length < 2 ? xs[0] ?? "" : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = countryBySlug((await params).country);
  if (!c) return {};
  const { retreats, guides } = await load(c);
  const prices = retreats.map(fromPrice).filter((p): p is number => p !== null);
  const real = retreats.some((r) => !r.is_sample && !r.host.is_sample) || guides.length > 0;
  const description = describe([`Yoga retreats in ${theCountry(c.name)}${prices.length ? ` from ${money(Math.min(...prices))} per person` : ""}`, "Compare full prices, dates and refund terms", "See local teachers, guides and answers from other guests"]);
  return { title: withBrand(`Yoga Retreats in ${theCountry(c.name)}`), description, alternates: { canonical: `/destinations/${c.slug}` },
    openGraph: { title: `Yoga retreats in ${theCountry(c.name)}`, description, images: [retreats[0]?.images[0] ?? tileFor(c.name)?.src].filter((x): x is string => !!x) },
    // Google shouldn't be sent to a page with nothing on it yet.
    ...(real ? {} : { robots: { index: false } }) };
}

export default async function CountryPage({ params }: Props) {
  const c = countryBySlug((await params).country);
  if (!c) notFound();
  const [{ retreats, teachers, guides, questions }, counts] = await Promise.all([load(c), countryCounts()]);
  const where = theCountry(c.name), tile = tileFor(c.name);
  const cover = tile?.src.replace(/([?&])w=\d+/, "$1w=1600") ?? retreats[0]?.images[0];
  const priced = retreats.map((r) => fromPrice(r)).filter((p): p is number => p !== null);
  const days = retreats.map((r) => r.days), lo = Math.min(...days), hi = Math.max(...days);
  const next = retreats.flatMap((r) => r.dates.map((d) => d.start_date)).sort()[0];
  const towns = [...new Set(retreats.map((r) => r.location?.split(",")[0].trim()).filter((x): x is string => !!x))];
  const months = [...new Set(retreats.flatMap((r) => r.dates.map((d) => d.start_date.slice(0, 7))))].sort().slice(0, 12);
  const types = [...new Set(retreats.flatMap((r) => r.types))].filter((t) => TYPE_LABEL[t]).slice(0, 8);
  const near = COUNTRY_PAGES.filter((x) => x.region === c.region && x.slug !== c.slug).sort((a, b) => (counts.get(b.name) ?? 0) - (counts.get(a.name) ?? 0)).slice(0, 8);
  const path = `/destinations/${c.slug}`, q = encodeURIComponent(c.name), advice = travelAdvice(c);
  return (
    <Shell nav="destinations">
      <JsonLd data={[breadcrumb(path, [["Destinations", "/destinations"], [c.name, path]]), webPage(path, { type: "CollectionPage", name: `Yoga retreats in ${where}`, image: cover }),
        ...(retreats.length ? [itemList(path, `Yoga retreats in ${where}`, retreats.slice(0, 30).map((r) => ({ name: r.title, url: `/retreats/${r.slug}` })))] : [])]} />
      <main>
        <section className={`page-hero${cover ? " img" : ""}`}>
          {cover && <img {...photo(cover, "100vw")} alt={tile?.alt ?? `${retreats[0]?.title ?? c.name}`} fetchPriority="high" />}
          <div className="wrap">
            <nav className="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">›</span><a href="/destinations">Destinations</a><span aria-hidden="true">›</span><span aria-current="page">{c.name}</span></nav>
            <h1>Yoga retreats in {where}</h1>
            <p className="lede">{retreats.length ? `${retreats.length} retreat${retreats.length === 1 ? "" : "s"}${towns.length ? ` in ${list(towns.slice(0, 4))}` : ""}. Every price is the full price per person.` : "Nothing is listed here yet. Here is what we have nearby."}</p>
            <div className="row"><ShareButton url={path} title={`Yoga retreats in ${where}`} image={cover} className="btn btn-light btn-sm" icon /></div>
          </div>
        </section>
        <div className="wrap app-page place-page">
          {retreats.length > 0 && <section aria-labelledby="placeFacts"><h2 id="placeFacts" className="visually-hidden">At a glance</h2>
            <dl className="place-facts">
              {priced.length > 0 && <div><dt>Price per person</dt><dd>{Math.min(...priced) === Math.max(...priced) ? money(priced[0]) : `${money(Math.min(...priced))} to ${money(Math.max(...priced))}`}</dd></div>}
              <div><dt>Length</dt><dd>{lo === hi ? `${lo} day${lo === 1 ? "" : "s"}` : `${lo} to ${hi} days`}</dd></div>
              {next && <div><dt>Next start date</dt><dd>{longDate(next)}</dd></div>}
              {teachers.length > 0 && <div><dt>Teachers here</dt><dd>{teachers.length === 12 ? "12 or more" : teachers.length}</dd></div>}
            </dl></section>}
          {c.slug === "indonesia" && <p><a className="link-arrow" href="/destination">Read our Bali guide: areas, weather and entry rules</a></p>}
          {retreats.length > 0 ? <section aria-labelledby="placeRetreats">
            <div className="section-head tight"><h2 id="placeRetreats">Retreats in {where}</h2>{retreats.length > 9 && <a className="link-arrow" href={`/search?q=${q}`}>See all {retreats.length}</a>}</div>
            {(months.length > 1 || types.length > 1) && <div className="place-filters">
              {months.length > 1 && <div className="chips" role="group" aria-label="Choose a month">{months.map((m) => <a key={m} className="chip" href={`/search?q=${q}&month=${m}`}>{new Date(`${m}-15`).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</a>)}</div>}
              {types.length > 1 && <div className="chips" role="group" aria-label="Choose a type">{types.map((t) => <a key={t} className="chip" href={`/search?q=${q}&type=${t}`}>{TYPE_LABEL[t]}</a>)}</div>}</div>}
            <div className="cards">{retreats.slice(0, 9).map((r) => <RetreatCard key={r.id} r={r} />)}</div>
          </section> : <div className="empty"><div className="ico-circle"><Icon name="pin" /></div><h2>No retreats in {where} yet</h2><p>We add new places as hosts pass our checks. Ask other guests where they’ve been, or look at every retreat we have.</p><div className="row" style={{ justifyContent: "center" }}><a className="btn btn-dark" href="/search">See all retreats</a><a className="btn btn-outline" href="/for-hosts">I host retreats here</a></div></div>}
          {teachers.length > 0 && <section aria-labelledby="placeTeachers"><div className="section-head tight"><h2 id="placeTeachers">Teachers in {where}</h2><a className="link-arrow" href={`/teachers?country=${q}`}>See all teachers here</a></div><div className="teacher-grid">{teachers.slice(0, 4).map((t) => <TeacherCard key={t.id} t={t} />)}</div></section>}
          {guides.length > 0 && <section aria-labelledby="placeGuides"><h2 id="placeGuides">Read before you go</h2><div className="cards">{guides.map((a) => <ArticleCard key={a.id} a={a} />)}</div></section>}
          <section aria-labelledby="placeQuestions"><h2 id="placeQuestions">Questions about {where}</h2>
            {questions.length > 0 ? <ul className="timeline">{questions.map((x) => { const n = x.answers[0]?.count ?? 0; return <li key={x.id}><a href={`/community/${x.id}`}>{x.title}</a><span className="muted small">{n} answer{n === 1 ? "" : "s"}</span></li>; })}</ul> : <p className="muted">Nobody has asked about {where} yet.</p>}
            <a className="btn btn-outline btn-sm" href="/community/new?topic=destinations">Ask the community</a></section>
          {advice && <section className="panel" aria-labelledby="placeAdvice"><h2 id="placeAdvice">Entry rules and safety</h2><p className="muted" style={{ margin: 0 }}>Rules change, so check the UK government’s page before you book flights: <a href={advice} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>travel advice for {where} on GOV.UK</a>.</p></section>}
          <nav aria-labelledby="placeNear"><h2 id="placeNear">More in {c.regionName}</h2><div className="chips">{near.map((x) => <a key={x.slug} className="chip" href={`/destinations/${x.slug}`}>{x.name}{counts.get(x.name) ? ` (${counts.get(x.name)})` : ""}</a>)}<a className="chip" href="/destinations">All destinations</a></div></nav>
        </div>
      </main>
      <AskEmily band title="Ask Emily" lede={`Tell Emily what you’re looking for in ${where} and she’ll suggest retreats and teachers.`}
        suggestions={[`A beginner retreat in ${where}`, `Teachers in ${where}`, "What should I pack?", "What if I need to cancel?"]} placeholder={`Ask Emily about ${where}…`} />
    </Shell>
  );
}
