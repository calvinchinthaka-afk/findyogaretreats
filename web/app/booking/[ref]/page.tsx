import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { requireViewer, isModerator } from "@/lib/auth";
import { loadBooking, onCheckoutCompleted } from "@/lib/bookings";
import { stripe } from "@/lib/stripe";
import { payBalance, guestCancel } from "@/app/actions/booking";
import { dateRange, longDate, money, POLICY_LABEL } from "@/lib/format";
import { refundFor, refundLine } from "@/lib/policy";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata: Metadata = { title: "Your booking | FindYogaRetreats", robots: { index: false } };

type Props = { params: Promise<{ ref: string }>; searchParams: Promise<Record<string, string | undefined>> };

export default async function BookingPage({ params, searchParams }: Props) {
  const { ref } = await params;
  const sp = await searchParams;
  const v = await requireViewer(`/booking/${ref}`);
  let b = await loadBooking({ ref });
  if (!b || (b.guest_id !== v.id && b.host.user_id !== v.id && !isModerator(v))) redirect("/account");

  // Back from Stripe before the webhook arrived: confirm the payment straight away.
  if (sp.paid) {
    const pending = b.payments.filter((x) => x.status === "pending" && x.stripe_session_id);
    for (const pay of pending) {
      const session = await stripe().checkout.sessions.retrieve(pay.stripe_session_id!);
      if (session.status === "complete") await onCheckoutCompleted(session);
    }
    if (pending.length) b = (await loadBooking({ ref }))!;
  }

  const isGuest = b.guest_id === v.id;
  const held = b.payments.filter((x) => x.status === "paid" || x.status === "partially_refunded").reduce((s, x) => s + x.amount - x.amount_refunded, 0);
  const owed = b.status === "confirmed" ? b.total - b.amount_paid : 0;
  const refundNow = refundFor({ policy: b.cancellation_policy, freeDays: b.free_cancel_days, startDate: b.date.start_date, deposit: b.deposit, paid: held });
  const released = b.payments.some((x) => x.released_at);

  return (
    <Shell>
      <main className="wrap app-page" style={{ maxWidth: 860 }}>
        {sp.paid && b.status === "confirmed" && <p className="notice"><b>Payment received.</b> We’ve emailed your confirmation.</p>}
        {sp.paid && b.status === "requested" && <p className="notice"><b>Request sent.</b> We’ve put a hold on your card and asked the host. We’ll email you their answer.</p>}
        {sp.cancelled && <p className="notice">Your booking is cancelled. Any refund is on its way to your card.</p>}
        {sp.error === "confirm" && <p className="notice error">Please tick the box to confirm you want to cancel.</p>}
        <p className="eyebrow">Booking {b.ref}</p>
        <h1>{b.retreat.title}</h1>
        <div className="status-line" style={{ marginBottom: 24 }}><StatusBadge status={b.status} /> {b.on_hold && <span className="badge red">On hold: {b.hold_reason}</span>}</div>

        <div className="panel stack">
          <dl className="kv">
            <dt>Dates</dt><dd>{dateRange(b.date.start_date, b.date.end_date)}</dd>
            <dt>Host</dt><dd>{b.host.name}</dd>
            <dt>Room</dt><dd>{b.room.name}</dd>
            <dt>Guests</dt><dd>{b.guests} · {b.first_name} {b.last_name}</dd>
            <dt>Total</dt><dd>{money(b.total, b.currency)}</dd>
            <dt>Paid</dt><dd>{money(b.amount_paid, b.currency)}{b.amount_refunded ? ` (refunded ${money(b.amount_refunded, b.currency)})` : ""}</dd>
            {owed > 0 && <><dt>Balance</dt><dd>{money(owed, b.currency)} due by {longDate(b.balance_due_date ?? b.date.start_date)}</dd></>}
            <dt>Cancellation</dt><dd>{POLICY_LABEL[b.cancellation_policy]} · {refundLine(b.cancellation_policy, b.free_cancel_days, b.date.start_date)}</dd>
          </dl>
          {owed > 0 && isGuest && (
            <form action={payBalance}><input type="hidden" name="ref" value={b.ref} /><button className="btn btn-primary" type="submit">Pay balance of {money(owed, b.currency)}</button></form>
          )}
          <div className="secure-note"><Icon name="shield" /> {released ? "This retreat has started and the host has been paid." : "Your payments are held by FindYogaRetreats until the retreat starts."}</div>
        </div>

        {isGuest && b.status === "confirmed" && !released && (
          <details className="panel mt-2">
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>Cancel this booking</summary>
            <p className="mt-1">If you cancel today you get <b>{money(refundNow.refund, b.currency)}</b> back. {refundNow.rule}</p>
            <form action={guestCancel} className="stack">
              <input type="hidden" name="ref" value={b.ref} />
              <label className="check"><input type="checkbox" name="confirm" value="yes" /> Yes, cancel my booking</label>
              <button className="btn btn-outline" type="submit">Cancel booking</button>
            </form>
          </details>
        )}
        <div className="row mt-2">
          <a className="btn btn-dark" href="/account">My trips</a>
          <a className="btn btn-outline" href={`/retreats/${b.retreat.slug}`}>View retreat</a>
          <a className="btn btn-outline" href="/messages">Messages</a>
        </div>
      </main>
    </Shell>
  );
}
