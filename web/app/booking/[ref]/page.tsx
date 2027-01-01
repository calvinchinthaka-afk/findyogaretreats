import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { StatusBadge } from "@/components/StatusBadge";
import { RefundTable } from "@/components/RefundTable";
import { requireViewer, staffCan } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { loadBooking, onCheckoutCompleted } from "@/lib/bookings";
import { stripe } from "@/lib/stripe";
import { isConfigured } from "@/lib/env";
import { payBalance, guestCancel, guestMove } from "@/app/actions/booking";
import { getRetreatById } from "@/lib/retreats";
import { moveOptions } from "@/lib/moves";
import { bookedLines, moveBlock } from "@/lib/booking-options.ts";
import { addDays, dateRange, longDate, money, POLICY_LABEL, today } from "@/lib/format";
import { refundFor } from "@/lib/policy.ts";
import { INTERMEDIARY, INSURANCE_TIP } from "@/lib/emails";
import { heard } from "@/lib/say.ts";
import { VoucherBox } from "@/components/VoucherBox";
import { chosenVoucher } from "@/lib/vouchers";
import { splitWithVoucher } from "@/lib/voucher.ts";

export const metadata: Metadata = { title: "Your booking | FindYogaRetreats", robots: { index: false } };

type Props = { params: Promise<{ ref: string }>; searchParams: Promise<Record<string, string | undefined>> };

export default async function BookingPage({ params, searchParams }: Props) {
  const { ref } = await params;
  const sp = await searchParams;
  const v = await requireViewer(`/booking/${ref}`);
  let b = await loadBooking({ ref });
  if (!b || (b.guest_id !== v.id && b.host.user_id !== v.id && !staffCan(v, "bookings"))) redirect("/account");

  // Back from Stripe before the webhook arrived: confirm the payment now (safe to repeat).
  if (sp.paid && isConfigured.stripe()) {
    const pending = b.payments.filter((x) => x.status === "pending" && x.stripe_session_id);
    for (const pay of pending) await onCheckoutCompleted(await stripe().checkout.sessions.retrieve(pay.stripe_session_id!));
    if (pending.length) b = (await loadBooking({ ref }))!;
  }

  const isGuest = b.guest_id === v.id;
  const { data: info } = await admin().from("booking_guest_info").select("pre_arrival_form_status").eq("booking_id", b.id).maybeSingle();
  const { data: sched } = await admin().from("schedules").select("published_at").eq("retreat_date_id", b.retreat_date_id).maybeSingle();
  const held = b.payments.filter((x) => x.status === "paid" || x.status === "partially_refunded").reduce((s, x) => s + x.amount_pence - x.amount_refunded_pence, 0);
  const owed = b.status === "confirmed" && b.balance_rule !== "on_arrival" ? b.total_pence - b.amount_paid_pence : 0;
  const now = refundFor({ policy: b.cancellation_policy, startDate: b.date.start_date, paid: held, coolingOffUntil: b.cooling_off_until });
  const gift = owed > 0 && isGuest ? await chosenVoucher(v.id) : null, split = splitWithVoucher(gift?.balance ?? 0, owed);
  const byVoucher = b.payments.filter((x) => x.voucher_id && ["paid", "partially_refunded", "refunded"].includes(x.status)).reduce((s, x) => s + x.amount_pence, 0);
  const inCoolingOff = !!b.cooling_off_until && new Date(b.cooling_off_until) > new Date();
  const started = b.date.start_date <= today();
  const retreat = isGuest && b.status === "confirmed" && !started ? await getRetreatById(b.retreat_id) : null;
  const moveTo = retreat && !moveBlock(b, b.date.start_date, retreat.booking_options, today()) ? await moveOptions(b, retreat) : null;
  const added = bookedLines(b);

  return (
    <Shell>
      <main className="wrap app-page" style={{ maxWidth: 900 }}>
        {sp.paid && b.status === "confirmed" && <p className="notice"><b>Payment received.</b> {sp.demo ? "(Demo: simulated payment.) " : ""}We’ve emailed your confirmation.</p>}
        {sp.paid && b.status === "pending_payment" && <p className="notice warn">We’re confirming your payment. Refresh in a moment.</p>}
        {sp.cancelled && <p className="notice">Your booking is cancelled. Any refund is on its way to your card{byVoucher ? ", and the part you paid by gift voucher is back on the voucher" : ""}.</p>}
        {sp.moved && <p className="notice"><b>Your booking has moved.</b> We’ve told your host. Please fill in the pre-arrival form again with your new travel times.</p>}
        {sp.saved && <p className="notice">Thanks, your pre-arrival details are saved and shared with your host.</p>}
        {sp.error && <p className="notice error">{sp.error === "confirm" ? "Please tick the box to confirm you want to cancel." : heard(sp.error)}</p>}
        <p className="eyebrow">Booking {b.ref}</p>
        <h1>{b.retreat.title}</h1>
        <div className="status-line" style={{ marginBottom: 24 }}><StatusBadge status={b.status} />{b.on_hold && <span className="badge red">Under review</span>}{inCoolingOff && b.status !== "cancelled" && <span className="badge green">Cooling-off until {new Date(b.cooling_off_until!).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" })}</span>}</div>

        {isGuest && b.status === "confirmed" && (
          <div className="grid-3" style={{ marginBottom: 20 }}>
            <a className={`panel task-card${info?.pre_arrival_form_status === "completed" ? " done" : ""}`} href={`/booking/${b.ref}/pre-arrival`}><Icon name="edit" /><b>Pre-arrival form</b><small>{info?.pre_arrival_form_status === "completed" ? "Done, you can still edit it" : "Arrival, emergency contact, food needs"}</small></a>
            <a className="panel task-card" href={`/booking/${b.ref}/schedule`}><Icon name="calendar" /><b>Schedule</b><small>{sched?.published_at ? "Your daily timetable" : "Your host is preparing it"}</small></a>
            <a className="panel task-card" href="/messages"><Icon name="chat" /><b>Messages</b><small>Talk to {b.host.name}</small></a>
          </div>
        )}

        <div className="panel stack">
          <dl className="kv">
            <dt>Dates</dt><dd>{dateRange(b.date.start_date, addDays(b.date.end_date, b.extra_nights ?? 0))}{b.moved_from && <span className="small muted"> (moved from {longDate(b.moved_from)})</span>}</dd>
            <dt>Host</dt><dd><a href={`/hosts/${b.host.slug}`}>{b.host.name}</a></dd>
            {b.room_choice && <><dt>Room</dt><dd>{b.room_choice}</dd></>}
            <dt>Guests</dt><dd>{b.guests_count}</dd>
            {added.length > 0 && <><dt>Added</dt><dd>{added.join(", ")} ({money(b.extras_pence ?? 0)})</dd></>}
            <dt>Total</dt><dd>{money(b.total_pence)}</dd>
            <dt>Paid</dt><dd>{money(b.amount_paid_pence)}{b.amount_refunded_pence ? ` (refunded ${money(b.amount_refunded_pence)})` : ""}{byVoucher ? `, including ${money(byVoucher)} by gift voucher` : ""}</dd>
            {owed > 0 && <><dt>Balance</dt><dd>{money(owed)} due by {longDate(b.balance_due_date ?? b.date.start_date)}</dd></>}
            {b.balance_rule === "on_arrival" && b.total_pence > b.amount_paid_pence && b.status === "confirmed" && <><dt>On arrival</dt><dd>{money(b.total_pence - b.amount_paid_pence)} paid to the host</dd></>}
            <dt>Cancellation</dt><dd>{POLICY_LABEL[b.cancellation_policy]}</dd>
          </dl>
          {owed > 0 && isGuest && <><VoucherBox back={`/booking/${b.ref}`} due={owed} voucher={gift} said={sp.voucher} /><form action={payBalance}><input type="hidden" name="ref" value={b.ref} /><input type="hidden" name="expect_card" value={split.card} /><button className="btn btn-primary" type="submit">{split.voucher ? (split.card ? <>Pay the other {money(split.card)}</> : <>Pay the balance with your voucher</>) : <>Pay balance of {money(owed)}</>}</button></form></>}
          {b.status === "confirmed" && <RefundTable policy={b.cancellation_policy} startDate={b.date.start_date} deposit={b.deposit_pence} total={b.balance_rule === "on_arrival" ? b.deposit_pence : b.total_pence} balanceDueDate={b.balance_due_date} bookedOn={(b.booked_at ?? b.created_at).slice(0, 10)} />}
          <div className="secure-note"><Icon name="shield" /> {INTERMEDIARY}</div>
          <p className="small muted" style={{ margin: 0 }}>{INSURANCE_TIP}</p>
        </div>

        {moveTo && (
          <details className="panel mt-2" id="move" open={!!sp.error && sp.error !== "confirm"}>
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>Move to another date</summary>
            {moveTo.length ? (
              <form action={guestMove} className="stack mt-1">
                <input type="hidden" name="ref" value={b.ref} />
                <p style={{ margin: 0 }}>You can move once, at the same price. Your room and anything you added stay the same.</p>
                <div className="fld"><label htmlFor="moveDate">New date</label><select id="moveDate" name="date" required defaultValue=""><option value="" disabled>Choose a date</option>
                  {moveTo.map((d) => <option key={d.id} value={d.id}>{dateRange(d.start_date, addDays(d.end_date, b.extra_nights ?? 0))}</option>)}</select></div>
                <label className="check"><input type="checkbox" name="confirm" value="yes" /> Yes, move my booking. I understand the refund dates move with it.</label>
                <button className="btn btn-outline" type="submit">Move my booking</button>
              </form>
            ) : <p className="mt-1">There are no other dates at the same price with enough places right now. <a href="/messages" style={{ textDecoration: "underline" }}>Message your host</a> to ask about other dates.</p>}
          </details>
        )}

        {isGuest && b.status === "confirmed" && !started && (
          <details className="panel mt-2">
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>Cancel this booking</summary>
            <p className="mt-1">If you cancel now you get <b>{money(now.refund)}</b> back. {now.rule}</p>
            <form action={guestCancel} className="stack">
              <input type="hidden" name="ref" value={b.ref} />
              <label className="check"><input type="checkbox" name="confirm" value="yes" /> Yes, cancel my booking</label>
              <button className="btn btn-outline" type="submit">Cancel booking</button>
            </form>
          </details>
        )}
        {isGuest && started && b.status !== "cancelled" && <p className="notice mt-2">Need help during or after your retreat? <a href="/contact?topic=booking">Contact our team</a>.</p>}
        <div className="row mt-2"><a className="btn btn-dark" href="/account">My trips</a><a className="btn btn-outline" href={`/retreats/${b.retreat.slug}`}>View retreat</a></div>
      </main>
    </Shell>
  );
}
