import { photo, CARD } from "@/lib/photo.ts";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { RefundTable } from "@/components/RefundTable";
import { requireViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { getRetreatBySlug, isBookable } from "@/lib/retreats";
import { quote } from "@/lib/pricing.ts";
import { bookedWithin14Days } from "@/lib/policy.ts";
import { startBooking } from "@/app/actions/booking";
import { simulatePayments } from "@/lib/bookings";
import { INTERMEDIARY, INSURANCE_TIP } from "@/lib/emails";
import { COUNTRIES } from "@/lib/countries";
import { dateRange, longDate, money, POLICY_LABEL } from "@/lib/format";

export const metadata: Metadata = { title: "Confirm and pay | FindYogaRetreats", robots: { index: false } };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> };

const ERRORS: Record<string, string> = {
  details: "Please fill in your name, country, mobile and date of birth.",
  agree: "Please tick the box to agree to the cancellation and booking terms.",
  full: "Sorry, those places were just taken. Please choose fewer guests or another date.",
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
  if (!date) notFound();
  const opt = r.room_options.find((o) => o.id === sp.room) ?? r.room_options[0];
  const guests = Math.max(1, Math.min(Number(sp.guests) || 1, Math.max(1, date.spots_left), 8));
  const q = quote({ pricePp: date.price_pp_pence, depositPp: date.deposit_pp_pence, supplementPp: opt?.supplement_pence ?? 0, guests, startDate: date.start_date, balanceRule: r.balance_rule });
  const { data: priv } = await admin().from("guest_private_details").select("phone, date_of_birth").eq("user_id", v.id).maybeSingle();
  const within14 = bookedWithin14Days(date.start_date);
  const ok = isBookable(r) && date.spots_left >= guests;

  return (
    <Shell>
      <main className="wrap">
        <div className="checkout">
          <div>
            <a className="link-arrow small" href={`/retreats/${r.slug}`} style={{ marginTop: 8 }}>← Back to retreat</a>
            <h1 style={{ fontSize: "clamp(30px,3.4vw,42px)", margin: "14px 0 20px" }}>Confirm and pay</h1>
            {sp.error && <p className="notice error">{ERRORS[sp.error] ?? ERRORS.server}</p>}
            {!ok && <p className="notice error">This date can’t be booked right now. <a href={`/retreats/${r.slug}`}>Choose another date</a>.</p>}
            {simulatePayments() && <p className="notice warn"><b>Demo mode:</b> no card is charged. Payment is simulated.</p>}
            <form action={startBooking} className="co-step">
              <input type="hidden" name="slug" value={r.slug} /><input type="hidden" name="date" value={date.id} />
              <input type="hidden" name="room" value={opt?.id ?? ""} /><input type="hidden" name="guests" value={guests} />
              <div className="co-section">
                <h2>Your details</h2>
                <p>Shared with {r.host.name} once you’ve booked, so they can prepare for you.</p>
                <div className="form-grid">
                  <div className="fld"><label htmlFor="fn">First name</label><input id="fn" name="first_name" autoComplete="given-name" required defaultValue={v.profile.first_name ?? ""} /></div>
                  <div className="fld"><label htmlFor="ln">Last name</label><input id="ln" name="last_name" autoComplete="family-name" required defaultValue={v.profile.last_name ?? ""} /></div>
                  <div className="fld"><label htmlFor="ct">Country you live in</label>
                    <select id="ct" name="country" required defaultValue={v.profile.country_of_residence ?? "GB"}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
                  <div className="fld"><label htmlFor="ph">Mobile</label><input id="ph" name="phone" type="tel" autoComplete="tel" required defaultValue={priv?.phone ?? ""} /><span className="hint">For arrival day</span></div>
                  <div className="fld"><label htmlFor="dob">Date of birth</label><input id="dob" name="date_of_birth" type="date" autoComplete="bday" required defaultValue={priv?.date_of_birth ?? ""} /></div>
                </div>
                <p className="small muted mt-1">After booking we’ll ask for your arrival time, emergency contact and food needs in a short pre-arrival form.</p>
              </div>
              <div className="co-section">
                <h2>Payment</h2>
                <p>You pay <b>{money(q.payNow)}</b> today{q.payInFull ? " (the full price, as the retreat starts within 30 days)" : " as a deposit"}.
                  {q.balanceDueDate && <> The balance of <b>{money(q.balance)}</b> is due by {longDate(q.balanceDueDate)}. We’ll email you a link.</>}
                  {q.balanceOnArrival && <> The rest, <b>{money(q.balance)}</b>, is paid to {r.host.name} when you arrive.</>}
                  {" "}You’ll pay in pounds (GBP) on Stripe’s secure page. No booking or card fees.</p>
                {within14 && <p className="notice error"><b>Booked within 14 days: this booking is non-refundable.</b></p>}
                {!within14 && <p className="notice">Changed your mind? You can cancel for a full refund within <b>72 hours</b> of booking.</p>}
                <label className="check mt-2"><input type="checkbox" name="agree" required /> I’ve read the refund table and agree to the <a href="/legal#terms" style={{ textDecoration: "underline" }}>booking terms</a>. I understand my contract for the retreat is with the host.</label>
                <div className="secure-note"><Icon name="shield" /> {INTERMEDIARY}</div>
                <p className="small muted mt-1"><Icon name="info" /> {INSURANCE_TIP}</p>
              </div>
              <button className="btn btn-primary" type="submit" style={{ width: "100%", padding: 16 }} disabled={!ok}>Continue to pay {money(q.payNow)}</button>
            </form>
          </div>

          <aside className="summary" aria-label="Booking summary">
            {r.images[0] && <img {...photo(r.images[0], CARD)} alt="" />}
            <div className="summary-body">
              <h3>{r.title}</h3>
              <div className="small muted">{r.host.name} · {[r.location, r.country].filter(Boolean).join(", ")}</div>
              <hr className="divider" style={{ margin: "16px 0" }} />
              <div className="summary-row"><span>Dates</span><b>{dateRange(date.start_date, date.end_date)}</b></div>
              {opt && <div className="summary-row"><span>Room</span><b>{opt.name}</b></div>}
              <div className="summary-row"><span>Guests</span><b>{guests}</b></div>
              <div className="summary-row"><span>{money(date.price_pp_pence + (opt?.supplement_pence ?? 0))} × {guests}</span><span>{money(q.total)}</span></div>
              <div className="summary-row"><span>Booking and card fees</span><span>£0</span></div>
              <div className="summary-row total"><span>Total</span><span>{money(q.total)}</span></div>
              <div className="summary-row today"><span>Pay today</span><span>{money(q.payNow)}</span></div>
              {q.balance > 0 && <div className="summary-row"><span>{q.balanceOnArrival ? "On arrival" : `By ${longDate(q.balanceDueDate!)}`}</span><span>{money(q.balance)}</span></div>}
              <h4 style={{ margin: "18px 0 8px" }}>{POLICY_LABEL[r.cancellation_policy]} cancellation</h4>
              <RefundTable policy={r.cancellation_policy} startDate={date.start_date} deposit={q.payNow} total={q.balanceOnArrival ? q.payNow : q.total} balanceDueDate={q.balanceDueDate} />
            </div>
          </aside>
        </div>
      </main>
    </Shell>
  );
}
