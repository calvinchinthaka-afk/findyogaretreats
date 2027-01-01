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
import { chosenExtras, chosenNights, extrasParam } from "@/lib/booking-options.ts";
import { bookedWithin14Days } from "@/lib/policy.ts";
import { startBooking } from "@/app/actions/booking";
import { simulatePayments } from "@/lib/bookings";
import { INTERMEDIARY, INSURANCE_TIP } from "@/lib/emails";
import { COUNTRIES } from "@/lib/countries";
import { addDays, dateRange, longDate, money, POLICY_LABEL } from "@/lib/format";
import { env } from "@/lib/env";
import { About } from "@/components/Currency";
import { VoucherBox } from "@/components/VoucherBox";
import { chosenVoucher } from "@/lib/vouchers";
import { splitWithVoucher } from "@/lib/voucher.ts";

export const metadata: Metadata = { title: "Confirm and pay | FindYogaRetreats", robots: { index: false } };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> };

const ERRORS: Record<string, string> = {
  details: "Please fill in your name, country, mobile and date of birth.",
  agree: "Please tick the box to agree to the cancellation and booking terms.",
  full: "Sorry, those places were just taken. Please choose fewer guests, fewer extra nights or another date.",
  room: "Sorry, that room is now full on this date. Please go back and choose another room.",
  price: "The price changed while you were on this page. Please check the new total before you pay.",
  unavailable: "This retreat isn’t taking bookings for that date.",
  own: "You can’t book your own retreat.",
  example: "This is an example retreat, so it can’t be booked.",
  holds: "You have three bookings waiting to be paid for. Pay for one, or wait an hour for them to be let go, then try again.",
  voucher: "Your voucher’s balance has changed. Please check the amount below and try again.",
  server: "Something went wrong on our side. Please try again.",
};

export default async function Book({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const qs = new URLSearchParams(Object.entries(sp).filter(([k, x]) => ["date", "room", "guests", "extras", "nights"].includes(k) && x) as [string, string][]).toString();
  const v = await requireViewer(`/book/${slug}${qs ? `?${qs}` : ""}`);
  const r = await getRetreatBySlug(slug);
  if (!r) notFound();
  const date = r.dates.find((d) => d.id === sp.date) ?? r.dates[0];
  if (!date) notFound();
  const opt = r.room_options.find((o) => o.id === sp.room) ?? r.room_options[0];
  const guests = Math.max(1, Math.min(Number(sp.guests) || 1, Math.max(1, date.spots_left), 8));
  const extras = chosenExtras(sp.extras, r.booking_options, guests), nights = chosenNights(sp.nights, r.booking_options);
  const q = quote({ pricePp: date.price_pp_pence, depositPp: date.deposit_pp_pence, supplementPp: opt?.supplement_pence ?? 0, guests, startDate: date.start_date, balanceRule: r.balance_rule,
    extras, nights, nightPp: r.booking_options?.night?.price_pence });
  const { data: priv } = await admin().from("guest_private_details").select("phone, date_of_birth").eq("user_id", v.id).maybeSingle();
  const gift = await chosenVoucher(v.id), split = splitWithVoucher(gift?.balance ?? 0, q.payNow);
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
            <VoucherBox back={`/book/${slug}${qs ? `?${qs}` : ""}`} due={q.payNow} voucher={gift} said={sp.voucher} />
            <form action={startBooking} className="co-step">
              <input type="hidden" name="slug" value={r.slug} /><input type="hidden" name="date" value={date.id} />
              <input type="hidden" name="room" value={opt?.id ?? ""} /><input type="hidden" name="guests" value={guests} />
              <input type="hidden" name="extras" value={extrasParam(Object.fromEntries(extras.map((x) => [x.id, x.qty])))} /><input type="hidden" name="nights" value={nights} /><input type="hidden" name="expect" value={q.total} /><input type="hidden" name="expect_card" value={split.card} />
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
                <p>You pay <b>{money(q.payNow)}</b> today{q.payInFull ? " (the full price, as the retreat starts within 30 days)" : q.balanceOnArrival && (q.extras || q.nights) ? " (your deposit, plus what you added)" : " as a deposit"}.
                  {q.balanceDueDate && <> The balance of <b>{money(q.balance)}</b> is due by {longDate(q.balanceDueDate)}. We’ll email you a link.</>}
                  {q.balanceOnArrival && <> The rest, <b>{money(q.balance)}</b>, is paid to {r.host.name} when you arrive.</>}
                  {" "}You’ll pay in pounds (GBP) on Stripe’s secure page. No booking or card fees.</p>
                <p>What you pay here is held by Stripe, not sent straight to the host. It stays there until the retreat starts, or for {env.rates.maxHoldDays} days if that comes first.</p>
                {within14 && <p className="notice error"><b>Booked within 14 days: this booking is non-refundable.</b></p>}
                {!within14 && <p className="notice">Changed your mind? You can cancel for a full refund within <b>72 hours</b> of booking.</p>}
                <label className="check mt-2"><input type="checkbox" name="agree" required /> I’ve read the refund table and agree to the <a href="/legal#terms" style={{ textDecoration: "underline" }}>booking terms</a>. I understand my contract for the retreat is with the host.</label>
                <div className="secure-note"><Icon name="shield" /> {INTERMEDIARY}</div>
                <p className="small muted mt-1"><Icon name="info" /> {INSURANCE_TIP}</p>
              </div>
              <button className="btn btn-primary" type="submit" style={{ width: "100%", padding: 16 }} disabled={!ok}>{split.card ? <>Continue to pay {money(split.card)}</> : <>Book and pay with your voucher</>}</button>
            </form>
          </div>

          <aside className="summary" aria-label="Booking summary">
            {r.images[0] && <img {...photo(r.images[0], CARD)} alt="" />}
            <div className="summary-body">
              <h3>{r.title}</h3>
              <div className="small muted">{r.host.name} · {[r.location, r.country].filter(Boolean).join(", ")}</div>
              <hr className="divider" style={{ margin: "16px 0" }} />
              <div className="summary-row"><span>Dates</span><b>{dateRange(date.start_date, addDays(date.end_date, nights))}</b></div>
              {opt && <div className="summary-row"><span>Room</span><b>{opt.name}</b></div>}
              <div className="summary-row"><span>Guests</span><b>{guests}</b></div>
              <div className="summary-row"><span>{money(date.price_pp_pence + (opt?.supplement_pence ?? 0))} × {guests}</span><span>{money(q.stay)}</span></div>
              {date.full_price_pence && <p className="small muted" style={{ margin: "0 0 6px" }}>Early bird price. The full price is {money(date.full_price_pence)} each from {longDate(addDays(date.early_until!, 1))}.</p>}
              {nights > 0 && <div className="summary-row"><span>{nights} extra night{nights === 1 ? "" : "s"}</span><span>{money(q.nights)}</span></div>}
              {extras.map((x) => <div key={x.id} className="summary-row"><span>{x.qty > 1 ? `${x.qty} × ` : ""}{x.name}</span><span>{money(x.qty * x.unit_pence)}</span></div>)}
              <div className="summary-row"><span>Booking and card fees</span><span>£0</span></div>
              <div className="summary-row total"><span>Total</span><span>{money(q.total)}</span></div>
              <div className="summary-row today"><span>Pay today</span><span>{money(q.payNow)}</span></div>
              {split.voucher > 0 && <><div className="summary-row"><span>Gift voucher</span><span>−{money(split.voucher)}</span></div><div className="summary-row"><span>On your card</span><b>{money(split.card)}</b></div></>}
              <p className="small muted" style={{ margin: "0 0 6px" }}><About pence={split.card} note /></p>
              {q.balance > 0 && <div className="summary-row"><span>{q.balanceOnArrival ? "On arrival" : `By ${longDate(q.balanceDueDate!)}`}</span><span>{money(q.balance)}</span></div>}
              <h4 style={{ margin: "18px 0 8px" }}>{POLICY_LABEL[r.cancellation_policy]} cancellation</h4>
              <RefundTable policy={r.cancellation_policy} startDate={date.start_date} deposit={q.payNow} total={q.balanceOnArrival ? q.payNow : q.total} balanceDueDate={q.balanceDueDate} />
              {(extras.length > 0 || nights > 0) && <p className="small muted mt-1">Extras and extra nights follow the same refund rules as the rest of your booking.</p>}
            </div>
          </aside>
        </div>
      </main>
    </Shell>
  );
}
