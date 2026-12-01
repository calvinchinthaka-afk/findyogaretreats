import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth";
import { getRetreatBySlug, spacesLeft } from "@/lib/retreats";
import { priceFor } from "@/lib/pricing";
import { startBooking } from "@/app/actions/booking";
import { dateRange, longDate, money, POLICY_LABEL } from "@/lib/format";
import { refundLine, policySummary } from "@/lib/policy";

export const metadata: Metadata = { title: "Confirm and pay | FindYogaRetreats", robots: { index: false } };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> };

const ERRORS: Record<string, string> = {
  details: "Please fill in your name and a valid email.",
  agree: "Please tick the box to agree to the cancellation and booking terms.",
  full: "Sorry, there aren’t enough places left on that date any more.",
  unavailable: "This retreat isn’t taking bookings for that date.",
  server: "Something went wrong on our side. Please try again.",
};

export default async function Book({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const qs = new URLSearchParams(Object.entries(sp).filter(([k, x]) => ["date", "room", "guests"].includes(k) && x) as [string, string][]).toString();
  const v = await requireViewer(`/book/${slug}${qs ? `?${qs}` : ""}`);
  const r = await getRetreatBySlug(slug);
  if (!r) notFound();
  const date = r.dates.find((d) => d.id === sp.date) ?? r.dates[0];
  const room = r.rooms.find((x) => x.id === sp.room) ?? r.rooms[0];
  if (!date || !room) notFound();
  const left = (await spacesLeft([date.id]))[date.id] ?? 0;
  const guests = Math.max(1, Math.min(Number(sp.guests) || 1, Math.max(1, left)));
  const price = priceFor(r, room.price, date.start_date, guests);
  const [first, ...rest] = (v.profile.full_name ?? "").split(" ");
  const request = r.booking_mode === "request";

  return (
    <Shell>
      <main className="wrap">
        <div className="checkout">
          <div>
            <a className="link-arrow small" href={`/retreats/${r.slug}`} style={{ marginTop: 8 }}>← Back to retreat</a>
            <h1 style={{ fontSize: "clamp(30px,3.4vw,42px)", margin: "14px 0 20px" }}>{request ? "Request to book" : "Confirm and pay"}</h1>
            {sp.error && <p className="notice error">{ERRORS[sp.error] ?? ERRORS.server}</p>}
            {left < 1 && <p className="notice error">This date is fully booked. <a href={`/retreats/${r.slug}`}>Choose another date</a>.</p>}
            <form action={startBooking} className="co-step">
              <input type="hidden" name="slug" value={r.slug} />
              <input type="hidden" name="date" value={date.id} />
              <input type="hidden" name="room" value={room.id} />
              <input type="hidden" name="guests" value={guests} />
              <div className="co-section">
                <h2>Who’s coming?</h2>
                <p>We share these details with the host only after you book.</p>
                <div className="form-grid">
                  <div className="fld"><label htmlFor="fn">First name</label><input id="fn" name="first_name" autoComplete="given-name" required defaultValue={first} /></div>
                  <div className="fld"><label htmlFor="ln">Last name</label><input id="ln" name="last_name" autoComplete="family-name" required defaultValue={rest.join(" ")} /></div>
                  <div className="fld"><label htmlFor="em">Email</label><input id="em" name="email" type="email" autoComplete="email" required defaultValue={v.email} /><span className="hint">Your confirmation goes here</span></div>
                  <div className="fld"><label htmlFor="ph">Mobile</label><input id="ph" name="phone" type="tel" autoComplete="tel" defaultValue={v.profile.phone ?? ""} /><span className="hint">Only used by the host for arrival day</span></div>
                </div>
              </div>
              <div className="co-section">
                <h2>Anything the host should know?</h2>
                <div className="form-grid">
                  <div className="fld"><label htmlFor="lvl">Your yoga experience</label><select id="lvl" name="experience"><option>Never tried it</option><option>A few classes</option><option>I practise regularly</option><option>I teach</option></select></div>
                  <div className="fld"><label htmlFor="diet">Diet or allergies</label><input id="diet" name="diet" placeholder="e.g. nut allergy, gluten-free" /></div>
                  <div className="fld full"><label htmlFor="note">Message to the host</label><textarea id="note" name="note" placeholder="Arrival time, injuries, questions…" /></div>
                </div>
              </div>
              <div className="co-section">
                <h2>{request ? "How paying works" : "Payment"}</h2>
                <p>{request
                  ? <>Next you’ll enter your card with Stripe. We put a hold of <b>{money(price.deposit, r.currency)}</b> on it and only charge it if {r.host.name} accepts (they have up to 6 days).</>
                  : <>Next you’ll pay <b>{money(price.deposit, r.currency)}</b> securely with Stripe (card, Apple Pay or Google Pay).</>}
                  {price.balance > 0 && <> The balance of <b>{money(price.balance, r.currency)}</b> is due by {longDate(price.balanceDueDate!)}. We’ll email you a link.</>}</p>
                <label className="check mt-2"><input type="checkbox" name="agree" required /> I’ve read the cancellation terms on the right and agree to the <a href="/legal#terms" style={{ textDecoration: "underline" }}>booking terms</a>.</label>
                <div className="secure-note"><Icon name="shield" /> Your money is held by FindYogaRetreats and only paid to the host after your retreat starts.</div>
              </div>
              <button className="btn btn-primary" type="submit" style={{ width: "100%", padding: 16 }} disabled={left < 1}>
                {request ? `Continue: hold ${money(price.deposit, r.currency)}` : `Continue to pay ${money(price.deposit, r.currency)}`}
              </button>
            </form>
          </div>

          <aside className="summary" aria-label="Booking summary">
            {r.images[0] && <img src={r.images[0]} alt="" />}
            <div className="summary-body">
              <h3>{r.title}</h3>
              <div className="small muted">{r.host.name} · {[r.location, r.country].filter(Boolean).join(", ")}</div>
              <hr className="divider" style={{ margin: "16px 0" }} />
              <div className="summary-row"><span>Dates</span><b>{dateRange(date.start_date, date.end_date)}</b></div>
              <div className="summary-row"><span>Room</span><b>{room.name}</b></div>
              <div className="summary-row"><span>Guests</span><b>{guests}</b></div>
              <div className="summary-row"><span>{money(room.price, r.currency)} × {guests}</span><span>{money(price.total, r.currency)}</span></div>
              <div className="summary-row"><span>Booking fee</span><span>{money(0, r.currency)}</span></div>
              <div className="summary-row total"><span>Total</span><span>{money(price.total, r.currency)}</span></div>
              <div className="summary-row today"><span>{request ? "Held on your card" : "Pay today"}</span><span>{money(price.deposit, r.currency)}</span></div>
              {price.balance > 0 && <div className="summary-row"><span>Balance by {longDate(price.balanceDueDate!)}</span><span>{money(price.balance, r.currency)}</span></div>}
              <div className="refund-mini"><b>{POLICY_LABEL[r.cancellation_policy]}:</b> {policySummary(r.cancellation_policy, r.free_cancel_days)}. <b>{refundLine(r.cancellation_policy, r.free_cancel_days, date.start_date)}.</b></div>
            </div>
          </aside>
        </div>
      </main>
    </Shell>
  );
}
