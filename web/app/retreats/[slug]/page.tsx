import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { BookBox } from "@/components/BookBox";
import { getRetreatBySlug, spacesLeft, fromPrice } from "@/lib/retreats";
import { getViewer, isModerator } from "@/lib/auth";
import { askHost } from "@/app/actions/messages";
import { dateRange, money, POLICY_LABEL, addDays, longDate } from "@/lib/format";
import { policySummary } from "@/lib/policy";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await getRetreatBySlug((await params).slug);
  if (!r) return {};
  const price = fromPrice(r);
  return {
    title: `${r.title} | FindYogaRetreats`,
    description: r.summary ?? `${r.days}-day yoga retreat in ${r.location}. From ${price ? money(price, r.currency) : ""} per person.`,
    openGraph: { images: r.images[0] ? [r.images[0]] : [] },
    alternates: { canonical: `/retreats/${r.slug}` },
  };
}

const LEVEL: Record<string, string> = { all: "All levels", beginner: "Beginners welcome", intermediate: "Intermediate", advanced: "Advanced" };

export default async function RetreatPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const r = await getRetreatBySlug(slug);
  if (!r) notFound();
  const viewer = await getViewer();
  const isOwner = viewer?.host?.id === r.host_id;
  const live = r.status === "approved" && r.host.status === "approved";
  if (!live && !isOwner && !isModerator(viewer)) notFound();

  const left = await spacesLeft(r.dates.map((d) => d.id));
  const bookable = live && r.host.payouts_enabled && r.rooms.length > 0;
  const example = r.dates[0];
  const exampleStart = example?.start_date ?? addDays(new Date().toISOString().slice(0, 10), 90);
  const imgs = r.images.length ? r.images : ["https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=1400&q=70"];

  return (
    <Shell bodyClass="has-mbar">
      <main>
        {!live && <div className="wrap" style={{ paddingTop: 20 }}><p className="notice warn"><b>Preview.</b> Only you and our moderators can see this page until the retreat is approved (status: {r.status.replace("_", " ")}).</p></div>}
        {sp.cancelled && <div className="wrap" style={{ paddingTop: 20 }}><p className="notice warn">Payment cancelled. Nothing was charged and you can try again.</p></div>}
        <div className="r-top">
          <div className="wrap">
            <nav className="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">›</span><a href="/search">Yoga retreats</a>{r.country && <><span aria-hidden="true">›</span><a href={`/search?q=${encodeURIComponent(r.country)}`}>{r.country}</a></>}</nav>
            <div className="r-title-row">
              <div>
                <h1>{r.title}</h1>
                <div className="r-sub">
                  <span className="loc"><Icon name="pin" /> {[r.location, r.country].filter(Boolean).join(", ")}</span>
                  {r.host.status === "approved" && <span className="verified"><Icon name="shield" /> Verified host</span>}
                </div>
              </div>
            </div>
            <div className="gallery">
              {imgs.slice(0, 5).map((src, i) => <img key={src} className={i === 0 ? "g-main" : undefined} src={src} alt={i === 0 ? r.title : ""} />)}
            </div>
          </div>
        </div>

        <div className="wrap r-layout">
          <div className="r-main">
            <section id="overview">
              <div className="glance">
                <div><small>Duration</small><strong>{r.days} days</strong></div>
                <div><small>Level</small><strong>{LEVEL[r.level] ?? r.level}</strong></div>
                {r.styles.length > 0 && <div><small>Yoga styles</small><strong>{r.styles.join(", ")}</strong></div>}
                <div><small>Booking</small><strong>{r.booking_mode === "instant" ? "Instant confirmation" : "Host confirms within 6 days"}</strong></div>
              </div>
              {r.summary && <p className="lede" style={{ fontSize: 19 }}>{r.summary}</p>}
              <h2>About this retreat</h2>
              <div className="r-desc">{(r.description ?? "").split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}</div>
              <div className="host-line">
                <span className="host-av">{r.host.name.charAt(0)}</span>
                <div><strong>Hosted by {r.host.name}</strong><small>{r.host.location}</small></div>
              </div>
            </section>

            {r.includes.length > 0 && (
              <section>
                <h2>What’s included</h2>
                <ul className="cred-list">{r.includes.map((i) => <li key={i}><Icon name="check" /><span>{i}</span></li>)}</ul>
              </section>
            )}

            <section id="rooms">
              <h2>Rooms &amp; prices</h2>
              <div className="table-wrap"><table className="data-table">
                <thead><tr><th>Room</th><th>Price per person</th><th>Deposit</th></tr></thead>
                <tbody>{r.rooms.map((room) => (
                  <tr key={room.id}><td><b>{room.name}</b>{room.description && <><br /><span className="small muted">{room.description}</span></>}</td><td>{money(room.price, r.currency)}</td><td>{r.deposit_percent >= 100 ? "Pay in full" : `${r.deposit_percent}% · ${money(Math.round(room.price * r.deposit_percent / 100), r.currency)}`}</td></tr>
                ))}</tbody>
              </table></div>
              <p className="small muted mt-1">The balance is due {r.balance_due_days} days before the start date and paid securely through FindYogaRetreats. No booking or card fees.</p>
            </section>

            {r.dates.length > 0 && (
              <section id="dates">
                <h2>Dates</h2>
                <ul className="timeline">{r.dates.map((d) => <li key={d.id}><span>{dateRange(d.start_date, d.end_date)}</span><b>{(left[d.id] ?? 0) > 0 ? `${left[d.id]} places left` : "Fully booked"}</b></li>)}</ul>
              </section>
            )}

            <section id="cancellation">
              <h2>Cancellation: {POLICY_LABEL[r.cancellation_policy]}</h2>
              <p>{policySummary(r.cancellation_policy, r.free_cancel_days)}. {example ? <>For the {longDate(exampleStart)} start, that means a full refund if you cancel by <b>{longDate(addDays(exampleStart, -(r.cancellation_policy === "free" ? r.free_cancel_days : r.cancellation_policy === "flexible" ? 30 : 60)))}</b>.</> : null} If the host cancels, you get everything back. <a href="/cancellation-policies" style={{ textDecoration: "underline" }}>How our policies work</a></p>
            </section>

            <section id="ask">
              <h2>Ask the host</h2>
              {sp.ask === "empty" && <p className="notice error">Please write a message.</p>}
              {viewer ? (
                <form action={askHost} className="panel stack">
                  <input type="hidden" name="retreat_id" value={r.id} />
                  <input type="hidden" name="slug" value={r.slug} />
                  <div className="fld"><label htmlFor="message">Your question</label><textarea id="message" name="message" required maxLength={5000} placeholder="Dates, rooms, food, travel, anything…" /></div>
                  <button className="btn btn-dark" type="submit">Send to {r.host.name}</button>
                </form>
              ) : <p><a className="btn btn-outline" href={`/signin?next=${encodeURIComponent(`/retreats/${r.slug}#ask`)}`}>Sign in to ask a question</a></p>}
            </section>
          </div>

          <aside className="book" id="book" aria-label="Book this retreat">
            <BookBox slug={r.slug} currency={r.currency} depositPercent={r.deposit_percent} balanceDueDays={r.balance_due_days} mode={r.booking_mode}
              policy={r.cancellation_policy} freeDays={r.free_cancel_days} bookable={bookable}
              rooms={r.rooms.map((x) => ({ id: x.id, name: x.name, price: x.price }))}
              dates={r.dates.map((d) => ({ id: d.id, start: d.start_date, left: left[d.id] ?? 0 }))} />
          </aside>
        </div>
      </main>
    </Shell>
  );
}
