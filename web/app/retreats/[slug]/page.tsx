import { photo, THUMB } from "@/lib/photo.ts";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReportLink } from "@/components/ReportLink";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { BookBox } from "@/components/BookBox";
import { RefundTable } from "@/components/RefundTable";
import { VerifiedTick } from "@/components/VerifiedTick";
import { AsSeenIn } from "@/components/AsSeenIn";
import { FALLBACK_IMG, RetreatCard } from "@/components/RetreatCard";
import { SaveButton } from "@/components/SaveButton";
import { ShareButton } from "@/components/ShareButton";
import { onlyPublic } from "@/lib/teachers";
import { countryHref, theCountry } from "@/lib/destinations.ts";
import { getRetreatBySlug, roomsLeft, searchRetreats, fromPrice, isPublic, isBookable, TYPE_LABEL } from "@/lib/retreats";
import { Character, SectionNav, Accommodation, Included, Extras, Programme, Food, Team, Location, Travel, Faqs, WhyBook, MoreFromHost } from "@/components/RetreatSections";
import { ageText, groupText, levelText, videoEmbed, GUESTS, type RetreatDetails } from "@/lib/retreat-details";
import { getViewer, staffCan } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { askHost } from "@/app/actions/messages";
import { dateRange, longDate, money, POLICY_LABEL } from "@/lib/format";
import { policySummary } from "@/lib/policy.ts";
import { quote } from "@/lib/pricing.ts";
import { env } from "@/lib/env";
import { JsonLd, SITE, breadcrumb, webPage } from "@/components/JsonLd";
import { describe, shared, withBrand } from "@/lib/seo.ts";
import { COUNTRIES } from "@/lib/countries";
import { CurrencyPicker } from "@/components/Currency";
import { currencyGuide } from "@/lib/rates";

type LinkedTeacher = { id: string; slug: string; display_name: string; photo_url: string | null; styles: string[]; years_teaching: number | null; host_id: string | null; is_sample: boolean };
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> };

/** Why a message to the host wasn't sent. */
const ASK: Record<string, string> = {
  empty: "Please write a message.", busy: "You’ve sent a lot of messages in the last hour. Please wait a little, then send this one.",
  example: "This is an example host, so there’s nobody to read your message.",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await getRetreatBySlug((await params).slug);
  if (!r || !isPublic(r)) return {};
  const price = fromPrice(r);
  return {
    title: withBrand(r.title),
    description: about(r, price),
    openGraph: shared({ images: [r.images[0]] }),
    alternates: { canonical: `/retreats/${r.slug}` },
    ...(r.is_sample || r.host.is_sample ? { robots: { index: false } } : {}),
  };
}

/** What Google and shared links say about a retreat: only facts from the listing. */
const about = (r: NonNullable<Awaited<ReturnType<typeof getRetreatBySlug>>>, price: number | null | undefined) => describe([
  `${r.days}-day ${r.styles[0] ? `${r.styles[0]} ` : ""}yoga retreat in ${[r.location, r.country].filter(Boolean).join(", ")}`.replace(/yoga yoga/i, "yoga"),
  price ? `From ${money(price)} per person` : null,
  r.inclusions.length ? `Includes ${r.inclusions.slice(0, 3).map((x) => x.charAt(0).toLowerCase() + x.slice(1)).join(", ")}` : null,
  "See rooms, dates and refund terms",
]);
const countryName = (code: string | null) => (code ? COUNTRIES.find(([c]) => c === code)?.[1] ?? code : null);

export default async function RetreatPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const [r, viewer] = await Promise.all([getRetreatBySlug(slug), getViewer()]);
  if (!r) notFound();
  const isOwner = !!viewer?.host && viewer.host.id === r.host_id;
  if (!isPublic(r) && !isOwner && !staffCan(viewer, "retreats", "hosts")) notFound();

  const db = admin();
  const d = ((r as unknown as { details?: RetreatDetails }).details ?? {}) as RetreatDetails;
  const [sameHost, rooms, { data: checks }, { data: reviews }, { data: ratings }, { data: questions }, teachers, nearby, alike] = await Promise.all([
    searchRetreats({ hostId: r.host_id }, 6),
    r.room_options.some((o) => o.quantity) ? roomsLeft(r.id) : {},
    db.from("verifications").select("type, checked_at").eq("host_id", r.host_id).eq("status", "passed").neq("type", "other_insurance"),
    db.from("reviews").select("rating, text, guest_level, travelled_solo, host_reply, created_at, booking:bookings!inner(retreat_id, guest:profiles(first_name, country_of_residence))").eq("booking.retreat_id", r.id).eq("published", true).order("created_at", { ascending: false }).limit(20),
    db.from("reviews").select("rating, booking:bookings!inner(retreat_id)").eq("booking.retreat_id", r.id).eq("published", true),
    db.from("community_posts").select("id, title, created_at, answers:community_answers!community_answers_post_id_fkey(count)").eq("retreat_id", r.id).eq("status", "live").eq("answers.status", "live").order("created_at", { ascending: false }).limit(10),
    db.from("retreat_teachers").select("teacher:teachers(id, slug, display_name, photo_url, styles, years_teaching, host_id, is_sample)").eq("retreat_id", r.id).eq("status", "accepted")
      .then(({ data }) => onlyPublic((data ?? []).map((x) => x.teacher as unknown as LinkedTeacher))),
    r.country ? searchRetreats({ country: r.country }, 8) : [],
    r.types[0] ? searchRetreats({ type: r.types[0] }, 8) : [],
  ]);
  const others = sameHost.filter((x) => x.id !== r.id);
  // Same country first, then the same kind of retreat. The host’s own have their own section.
  const similar = [...new Map([...nearby, ...alike].filter((x) => x.host_id !== r.host_id).map((x) => [x.id, x])).values()].slice(0, 4);
  const revs = (reviews ?? []) as unknown as { rating: number; text: string | null; guest_level: string | null; travelled_solo: boolean | null; host_reply: string | null; created_at: string; booking: { guest: { first_name: string | null; country_of_residence: string | null } } }[];
  // While the site is a preview, bookings and reviews are examples: say so, and never tell Google they are real ratings.
  const isExample = env.previewMode || r.is_sample || r.host.is_sample;
  // The page lists the newest 20 reviews; the average and the count are for all of them.
  const total = ratings?.length ?? 0;
  const avg = total ? (ratings!.reduce((s, x) => s + (x.rating as number), 0) / total).toFixed(1) : null;
  const first = r.dates[0];
  const example = first ? quote({ pricePp: first.price_pp_pence, depositPp: first.deposit_pp_pence, guests: 1, startDate: first.start_date, balanceRule: r.balance_rule }) : null;
  const imgs = r.images.length ? r.images : [FALLBACK_IMG];

  // Google needs a start date, and only real retreats are real events.
  const jsonLd = first && !r.is_sample && !r.host.is_sample ? {
    "@type": "Event", "@id": `${SITE}/retreats/${r.slug}#event`, mainEntityOfPage: { "@id": `${SITE}/retreats/${r.slug}#webpage` }, name: r.title,
    eventStatus: "https://schema.org/EventScheduled", description: about(r, fromPrice(r)), image: imgs,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: { "@type": "Place", name: r.venue?.name ?? r.location, address: [r.location, r.country].filter(Boolean).join(", ") },
    organizer: { "@type": "Organization", name: r.host.name, url: `${SITE}/hosts/${r.host.slug}` },
    startDate: first.start_date, endDate: first.end_date, offers: { "@type": "Offer", price: first.price_pp_pence / 100, priceCurrency: "GBP", availability: first.spots_left > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut", url: `${SITE}/retreats/${r.slug}` },
    ...(avg && !isExample ? { aggregateRating: { "@type": "AggregateRating", ratingValue: avg, reviewCount: total } } : {}),
  } : null;

  return (
    <Shell bodyClass="has-mbar">
      <JsonLd data={[
        breadcrumb(`/retreats/${r.slug}`, [["Yoga retreats", "/search"], ...(r.country ? [[r.country, countryHref(r.country)] as [string, string]] : []), [r.title, `/retreats/${r.slug}`]]),
        webPage(`/retreats/${r.slug}`, { name: r.title, description: about(r, fromPrice(r)), image: imgs[0], ...(jsonLd ? { mainEntity: `${SITE}/retreats/${r.slug}#event` } : {}) }),
        ...(jsonLd ? [jsonLd] : []),
      ]} />
      <main>
        {!isPublic(r) && <div className="wrap" style={{ paddingTop: 20 }}><p className="notice warn"><b>Preview.</b> Only you and our moderators can see this page (status: {r.status.replace("_", " ")}).</p></div>}
        {sp.cancelled && <div className="wrap" style={{ paddingTop: 20 }}><p className="notice warn">Payment cancelled. Nothing was charged and you can try again.</p></div>}
        <div className="r-top">
          <div className="wrap">
            <nav className="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">›</span><a href="/search">Yoga retreats</a>{r.country && <><span aria-hidden="true">›</span><a href={countryHref(r.country)}>{r.country}</a></>}</nav>
            <div className="r-title-row">
              <div>
                <h1>{r.title}</h1>
                <div className="r-sub">
                  {avg && <span className="rating"><Icon name="star" /> {avg} <a href="#reviews">{total} {isExample ? "example " : ""}review{total === 1 ? "" : "s"}</a></span>}
                  <span className="loc"><Icon name="pin" /> {[r.location, r.country].filter(Boolean).join(", ")}</span>
                  <VerifiedTick checks={checks ?? []} isNew={r.host.trust_status === "new"} sample={isExample} />
                  <AsSeenIn hostId={r.host_id} />
                </div>
              </div>
              <div className="r-actions">
                <SaveButton id={r.id} name={r.title} />
                {isPublic(r) && <ShareButton url={`/retreats/${r.slug}`} title={r.title} image={r.images[0]} className="" icon />}
                <a href={`/compare?ids=${r.id}`} className="r-action-link"><Icon name="compare" /><span>Compare</span></a>
              </div>
            </div>
            <div className={`gallery${imgs.length < 5 ? ` g-${imgs.length}` : ""}`}>{imgs.slice(0, 5).map((src, i) => <img key={src + i} className={i === 0 ? "g-main" : undefined} {...photo(src, i === 0 ? "(max-width: 1100px) 100vw, 1200px" : "(max-width: 700px) 50vw, 320px")} alt={i === 0 ? `${r.title}, ${[r.location, r.country].filter(Boolean).join(", ")}` : `${r.title}: photo ${i + 1}`} {...(i ? { loading: "lazy" as const } : { fetchPriority: "high" as const })} />)}</div>
          </div>
        </div>

        <div className="wrap r-layout">
          <div className="r-main">
            <SectionNav d={d} r={r} hasReviews />
            <section id="overview">
              <div className="glance">
                <div><small>Duration</small><strong>{r.days} days</strong></div>
                <div><small>Level</small><strong>{levelText(r)}{d.no_experience ? ". No experience needed" : ""}</strong></div>
                {d.guests && d.guests !== "everyone" && <div><small>Who can come</small><strong>{GUESTS[d.guests]}</strong></div>}
                {ageText(d) && <div><small>Ages</small><strong>{ageText(d)}</strong></div>}
                {r.styles.length > 0 && <div><small>Yoga styles</small><strong>{r.styles.join(", ")}</strong></div>}
                {r.types.length > 0 && <div><small>Type</small><strong>{r.types.map((t) => TYPE_LABEL[t] ?? t).join(", ")}</strong></div>}
                {groupText(d) && <div><small>Group size</small><strong>{groupText(d)}</strong></div>}
                {d.languages && <div><small>Languages</small><strong>{d.languages}</strong></div>}
                {example && <div><small>Deposit today</small><strong>{money(example.payNow)} pp</strong></div>}
                <div><small>Balance</small><strong>{r.balance_rule === "on_arrival" ? "Paid to the host on arrival" : "Due 30 days before"}</strong></div>
              </div>
              {r.summary && <p className="lede" style={{ fontSize: 19 }}>{r.summary}</p>}
              <h2>About this retreat</h2>
              <div className="r-desc">{(r.description ?? "").split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}</div>
              <Character d={d} />
              {videoEmbed(d.video_url) && <div className="r-video"><iframe src={videoEmbed(d.video_url)!} title={`Video: ${r.title}`} loading="lazy" allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>}
              <div className="host-line">
                {r.host.photo_url ? <img className="host-av" {...photo(r.host.photo_url, THUMB)} alt={r.host.name} loading="lazy" /> : <span className="host-av">{r.host.name.charAt(0)}</span>}
                <div><strong>Hosted by <a href={`/hosts/${r.host.slug}`} style={{ textDecoration: "underline" }}>{r.host.name}</a></strong><small>{r.host.location}</small></div>
                <a className="btn btn-ghost" href={`/hosts/${r.host.slug}`} style={{ color: "var(--forest)" }}>View profile</a>
              </div>
            </section>

            {teachers.length > 0 && (
              <section id="teachers"><h2>{teachers.length === 1 ? "Your teacher" : "Your teachers"}</h2>
                <div className="grid-3">{teachers.map((t) => (
                  <a key={t.slug} href={`/teachers/${t.slug}`} className="panel teacher-mini">
                    {t.photo_url && <img {...photo(t.photo_url, THUMB)} alt={`${t.display_name}, yoga teacher`} loading="lazy" />}
                    <b>{t.display_name}</b><small className="muted">{t.styles.join(", ")}{t.years_teaching ? ` · ${t.years_teaching} years teaching` : ""}</small>
                    <span className="small teacher-more">Read {t.display_name.split(" ")[0]}’s story</span>
                  </a>))}</div>
              </section>
            )}

            <Accommodation r={r} />
            <Included r={r} d={d} />
            <Extras d={d} options={r.booking_options} />
            <Programme d={d} />
            <Food d={d} />
            <Team d={d} />

            <section id="dates">
              <h2>Dates and prices</h2>
              {r.dates.length ? (
                <div className="table-wrap"><table className="data-table">
                  <thead><tr><th>Dates</th><th>Price per person</th><th>Deposit today</th><th>Places</th></tr></thead>
                  <tbody>{r.dates.slice(0, 12).map((d) => <tr key={d.id}><td>{dateRange(d.start_date, d.end_date)}</td><td><b>{money(d.price_pp_pence)}</b>{d.full_price_pence && d.early_until && <><br /><small className="muted">Early bird until {longDate(d.early_until)}, then {money(d.full_price_pence)}</small></>}</td><td>{money(d.deposit_pp_pence)}</td><td>{d.spots_left > 0 ? `${d.spots_left} left` : "Fully booked"}</td></tr>)}</tbody>
                </table></div>
              ) : <p className="muted">No dates open right now. <a href={`/hosts/${r.host.slug}`}>Follow {r.host.name}</a> to hear about new dates.</p>}
              {r.dates.length > 12 && <p className="small mt-1">These are the first 12 dates. <a href="#book" style={{ textDecoration: "underline" }}>See every date in the booking box</a>.</p>}
              {r.room_options.length > 1 && <p className="small muted mt-1">Room choices: {r.room_options.map((o) => `${o.name}${o.supplement_pence ? ` (+${money(o.supplement_pence)} pp)` : ""}`).join(" · ")}</p>}
              <p className="small muted mt-1">Prices are in pounds and include everything listed. Guests pay no booking or card fees.{r.balance_rule === "on_arrival" ? " The rest is paid to the host when you arrive." : " The balance is due 30 days before the start; book within 30 days and you pay in full."}</p>
            </section>

            <section id="cancellation">
              <h2>Cancellation: {POLICY_LABEL[r.cancellation_policy]}</h2>
              <p>{policySummary(r.cancellation_policy)}. Here’s exactly what you’d get back{first ? ` for the ${dateRange(first.start_date, first.end_date)} dates (1 guest)` : ""}:</p>
              {first && example && <RefundTable policy={r.cancellation_policy} startDate={first.start_date} deposit={example.payNow} total={r.balance_rule === "on_arrival" ? example.payNow : example.total} balanceDueDate={example.balanceDueDate} />}
              <p className="small muted mt-1">Book 14 or more days ahead and you also get a <b>72-hour cooling-off period</b> with a full refund. Book within 14 days and the booking is non-refundable. If the host cancels, you get everything back. <a href="/cancellation-policies" style={{ textDecoration: "underline" }}>How it works</a></p>
              {r.booking_options?.moves && <p className="small muted"><b>Need a different date?</b> While you could still cancel for a full refund, you can move your booking once to another date at the same price. You do it yourself on your booking page.</p>}
            </section>

            <Location r={r} d={d} />
            <Travel r={r} d={d} />

            <section id="host">
              <h2>Your host</h2>
              <div className="host-line">
                {r.host.photo_url ? <img className="host-av" {...photo(r.host.photo_url, THUMB)} alt={r.host.name} loading="lazy" /> : <span className="host-av">{r.host.name.charAt(0)}</span>}
                <div><strong><a href={`/hosts/${r.host.slug}`} style={{ textDecoration: "underline" }}>{r.host.name}</a></strong><small>{r.host.location}</small>
                  <div className="mt-1"><VerifiedTick checks={(checks ?? []) as { type: string; checked_at: string | null }[]} sample={isExample} /></div></div>
              </div>
              {r.host.bio && <p className="mt-1">{r.host.bio}</p>}
              <p className="small muted">We check every host’s identity, teaching certificates, insurance and venue before their retreats go live.</p>
            </section>

            <section id="reviews">
              <h2>{isExample && revs.length ? "Example reviews" : "Reviews"} {avg && <span className="rating" style={{ fontSize: 20 }}><Icon name="star" /> {avg}</span>}</h2>
              {isExample && revs.length > 0 && <p className="muted">These are examples to show how reviews will look. They are not from real guests.</p>}
              {revs.length ? revs.map((rv, i) => (
                <div key={i} className="review">
                  <div className="row between"><b>{rv.booking.guest.first_name ?? "Guest"}{rv.booking.guest.country_of_residence ? ` · ${countryName(rv.booking.guest.country_of_residence)}` : ""}</b><span role="img" aria-label={`${rv.rating} out of 5`}>{"★".repeat(rv.rating)}{"☆".repeat(5 - rv.rating)}</span></div>
                  <small className="muted">{isExample ? "Example" : "Verified stay"} · {new Date(rv.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}{rv.guest_level ? ` · ${rv.guest_level}` : ""}{rv.travelled_solo ? " · travelled solo" : ""}</small>
                  {rv.text && <p>{rv.text}</p>}
                  {rv.host_reply && <p className="host-reply"><b>{r.host.name} replied:</b> {rv.host_reply}</p>}
                </div>
              )) : <p className="muted">No reviews yet. Only guests who stayed can review, and we publish every review, good or bad.</p>}
            </section>

            <Faqs d={d} />
            <WhyBook />
            <MoreFromHost r={r} others={others} />
            {similar.length > 0 && (
              <section id="similar"><h2>Similar retreats</h2>
                <div className="cards cols-2">{similar.map((x) => <RetreatCard key={x.id} r={x} />)}</div>
                {r.country && <p className="mt-1"><a className="link-arrow" href={countryHref(r.country)}>Everything in {theCountry(r.country)}</a></p>}
              </section>
            )}

            <section id="ask">
              <h2>Questions</h2>
              {(questions ?? []).length > 0 && <ul className="timeline">{(questions ?? []).map((q) => <li key={q.id}><a href={`/community/${q.id}`}>{q.title}</a><span className="muted small">{(q.answers as unknown as { count: number }[])[0]?.count ?? 0} answers</span></li>)}</ul>}
              <p className="small muted">Public questions help other guests. For anything personal, message the host privately below.</p>
              <div className="row"><a className="btn btn-outline btn-sm" href={`/community/new?retreat=${r.id}`}>Ask a public question</a></div>
              {sp.ask && ASK[sp.ask] && <p className="notice error mt-1" role="alert">{ASK[sp.ask]}</p>}
              {viewer ? (
                <form action={askHost} className="panel stack mt-2">
                  <input type="hidden" name="retreat_id" value={r.id} /><input type="hidden" name="slug" value={r.slug} />
                  <div className="fld"><label htmlFor="message">Private message to {r.host.name}</label><textarea id="message" name="message" required maxLength={5000} placeholder="Dates, rooms, food, anything…" /><span className="hint">Keep bookings and payments on FindYogaRetreats. Contact details are shared once you’ve booked.</span></div>
                  <button className="btn btn-dark" type="submit">Send</button>
                </form>
              ) : <p className="mt-1"><a className="btn btn-outline" href={`/signin?next=${encodeURIComponent(`/retreats/${r.slug}#ask`)}`}>Sign in to message the host</a></p>}
            </section>
            <ReportLink page={`/retreats/${r.slug}`} what="retreat" />
          </div>

          <aside className="book" id="book" aria-label="Book this retreat">
            <BookBox slug={r.slug} balanceRule={r.balance_rule} policy={r.cancellation_policy} bookable={isBookable(r)} sample={r.is_sample}
              options={r.room_options.filter((o) => o.active).map((o) => ({ id: o.id, name: o.name, supplement: o.supplement_pence, sleeps: o.sleeps ?? 1, kind: o.kind ?? "shared", bed: o.bed }))}
              request={d.booking === "request"}
              dates={r.dates.map((d) => ({ id: d.id, start: d.start_date, left: d.spots_left, price: d.price_pp_pence, deposit: d.deposit_pp_pence, full: d.full_price_pence, earlyUntil: d.early_until }))}
              extras={r.booking_options?.extras} night={r.booking_options?.night} rooms={rooms} guide={await currencyGuide()} />
            <CurrencyPicker id="bookCurrency" />
          </aside>
        </div>
      </main>
    </Shell>
  );
}
