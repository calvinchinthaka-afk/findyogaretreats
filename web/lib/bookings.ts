import "server-only";
import type Stripe from "stripe";
import { admin } from "./supabase/server";
import { stripe } from "./stripe";
import { env, isConfigured } from "./env";
import { addDays, dateRange, today } from "./format";
import { cardRegion, splitPayment, payoutSchedule } from "./money.ts";
import { bookedLines } from "./booking-options.ts";
import { coolingOffUntil, refundFor } from "./policy.ts";
import { bookingConfirmed, notify } from "./emails";
import { moderatorEmails } from "./auth";
import type { Booking, Host, Payment, Payout, Retreat, RetreatDate } from "./types";

/*
 * HOW THE MONEY MOVES
 * 1. The guest pays FindYogaRetreats through Stripe Checkout: the deposit, or everything when the
 *    retreat starts within 30 days. No card holds: a place is only sold if it's free right now.
 * 2. Funds stay in our Stripe balance (Stripe holds them; we never touch guest money in our bank).
 * 3. For each payment we work out commission (12%, or the host's lower rate), the 2% international
 *    card top-up if the card isn't UK, and schedule the host's share as payouts:
 *      main     → released when the retreat starts
 *      holdback → 15% kept until 48 hours after the retreat ends (complaint window)
 *    Nothing is held longer than MAX_HOLD_DAYS (Stripe's ~90-day limit).
 * 4. Cancellations refund by the policy snapshot (or in full within the 72-hour cooling-off) and
 *    payouts are recalculated; money already released is reversed from the host.
 * 5. Moderators can put a booking on hold: none of its payouts are released while it's held.
 */

export interface FullBooking extends Booking {
  retreat: Retreat; host: Host; date: RetreatDate; payments: Payment[]; payouts: Payout[];
}

export async function loadBooking(by: { id?: string; ref?: string }): Promise<FullBooking | null> {
  let q = admin().from("bookings").select("*, retreat:retreats(*), host:hosts(*), date:retreat_dates(*), payments(*), payouts(*)");
  q = by.id ? q.eq("id", by.id) : q.eq("ref", by.ref!);
  const { data } = await q.maybeSingle();
  if (!data) return null;
  (data.payments as Payment[]).sort((a, b) => a.created_at.localeCompare(b.created_at));
  return data as FullBooking;
}

export function newRef(): string {
  const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return "FYR-" + Array.from({ length: 6 }, () => abc[Math.floor(Math.random() * abc.length)]).join("");
}

/** Demo deployments without Stripe: payments are simulated so every flow can be tried. */
export const simulatePayments = () => !isConfigured.stripe() && env.demoLogins;

async function emailOf(userId: string | null): Promise<string> {
  if (!userId) return "";
  const { data } = await admin().from("profiles").select("email").eq("id", userId).single();
  return data?.email ?? "";
}

/** Starts a Stripe Checkout for the deposit, full payment or balance. Returns where to send the guest. */
export async function startCheckout(b: FullBooking, kind: "deposit" | "full" | "balance"): Promise<string> {
  const amount = kind === "balance" ? b.total_pence - b.amount_paid_pence : b.deposit_pence;
  if (amount <= 0) throw new Error("Nothing to pay");
  const db = admin();
  const { data: pay, error } = await db.from("payments").insert({ booking_id: b.id, kind, amount_pence: amount }).select("*").single<Payment>();
  if (error) throw error;
  const back = `${env.siteUrl}/booking/${b.ref}`;

  if (simulatePayments()) {
    await markPaymentPaid(pay.id, { cardCountry: "GB" });
    return `${back}?paid=1&demo=1`;
  }

  const label = kind === "balance" ? "Balance" : kind === "full" ? "Full payment" : "Deposit";
  const guestEmail = await emailOf(b.guest_id);
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    customer_email: guestEmail || undefined,
    client_reference_id: b.id,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: "gbp",
        unit_amount: amount,
        product_data: { name: `${label}: ${b.retreat.title}`, description: [dateRange(b.date.start_date, addDays(b.date.end_date, b.extra_nights ?? 0)), `${b.guests_count} guest(s)`, ...bookedLines(b), b.ref].join(" · ").slice(0, 480) },
      },
    }],
    payment_intent_data: {
      description: `${b.ref} ${label.toLowerCase()}`,
      transfer_group: b.ref,
      metadata: { booking_id: b.id, payment_id: pay.id, ref: b.ref },
    },
    metadata: { booking_id: b.id, payment_id: pay.id, ref: b.ref },
    expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    success_url: `${back}?paid=1`,
    cancel_url: kind === "balance" ? back : `${env.siteUrl}/retreats/${b.retreat.slug}?cancelled=1`,
  });
  await db.from("payments").update({ stripe_session_id: session.id }).eq("id", pay.id);
  return session.url!;
}

/** Stripe webhook (or the return page): a Checkout finished. Safe to call twice. */
export async function onCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
  const paymentId = session.metadata?.payment_id;
  if (!paymentId || session.payment_status !== "paid") return;
  const intent = await stripe().paymentIntents.retrieve(session.payment_intent as string, { expand: ["latest_charge"] });
  const charge = intent.latest_charge as Stripe.Charge | null;
  await markPaymentPaid(paymentId, { intentId: intent.id, chargeId: charge?.id ?? null, cardCountry: charge?.payment_method_details?.card?.country ?? null });
}

export async function markPaymentPaid(paymentId: string, o: { intentId?: string; chargeId?: string | null; cardCountry: string | null }) {
  const db = admin();
  // Only the first caller moves pending → paid, so webhooks arriving twice do nothing.
  const { data: pay } = await db.from("payments").update({
    status: "paid", stripe_payment_intent: o.intentId ?? null, stripe_charge_id: o.chargeId ?? null,
    card_country: o.cardCountry, card_region: cardRegion(o.cardCountry), paid_at: new Date().toISOString(),
  }).eq("id", paymentId).eq("status", "pending").select("*").maybeSingle<Payment>();
  if (!pay) return;

  const b = (await loadBooking({ id: pay.booking_id }))!;
  const first = b.status === "pending_payment" || b.status === "expired";
  const now = new Date();
  await db.from("bookings").update({
    amount_paid_pence: b.amount_paid_pence + pay.amount_pence,
    status: b.status === "completed" ? "completed" : "confirmed",
    stripe_payment_intent_ids: o.intentId ? [...b.stripe_payment_intent_ids, o.intentId] : b.stripe_payment_intent_ids,
    ...(first ? { booked_at: now.toISOString(), cooling_off_until: coolingOffUntil(now, b.date.start_date), card_region: cardRegion(o.cardCountry) } : {}),
  }).eq("id", b.id);
  await db.from("booking_guest_info").upsert({ booking_id: b.id }, { onConflict: "booking_id", ignoreDuplicates: true });
  await rebalancePayouts(b.id);

  const guestEmail = await emailOf(b.guest_id);
  if (pay.kind === "balance") {
    await db.from("email_jobs").update({ cancelled_at: now.toISOString() }).eq("booking_id", b.id).like("type", "balance%").is("sent_at", null);
    await notify.balancePaid(guestEmail, b.retreat.title, b.ref);
    return;
  }
  if (first) {
    const fresh = (await loadBooking({ id: b.id }))!;
    await bookingConfirmed({
      ref: b.ref, retreatTitle: b.retreat.title, startDate: b.date.start_date, endDate: addDays(b.date.end_date, b.extra_nights ?? 0), extras: bookedLines(b), total: b.total_pence,
      paid: fresh.amount_paid_pence, deposit: b.deposit_pence, balanceDueDate: b.balance_due_date, balanceRule: b.balance_rule,
      policy: b.cancellation_policy, coolingOffUntil: fresh.cooling_off_until, email: guestEmail, hostEmail: await emailOf(b.host.user_id),
    });
    await db.from("booking_guest_info").update({ pre_arrival_form_status: "sent" }).eq("booking_id", b.id);
    await scheduleEmails(fresh);
  }
}

/** Stripe webhook: the checkout timed out, so the held place is released. */
export async function onCheckoutExpired(session: Stripe.Checkout.Session): Promise<void> {
  const paymentId = session.metadata?.payment_id;
  if (!paymentId) return;
  const db = admin();
  const { data: pay } = await db.from("payments").update({ status: "cancelled" }).eq("id", paymentId).eq("status", "pending").select("*").maybeSingle<Payment>();
  if (pay && pay.kind !== "balance") await db.from("bookings").update({ status: "expired" }).eq("id", pay.booking_id).eq("status", "pending_payment");
}

async function scheduleEmails(b: FullBooking) {
  const at = (d: string) => new Date(d + "T08:00:00Z").toISOString();
  const jobs: { type: string; when: string }[] = [];
  const reminder = addDays(b.date.start_date, -21);
  if (reminder > today()) jobs.push({ type: "pre_arrival_reminder", when: at(reminder) });
  if (b.balance_due_date && b.total_pence > b.amount_paid_pence) {
    const soon = addDays(b.balance_due_date, -7);
    if (soon > today()) jobs.push({ type: "balance_reminder", when: at(soon) });
    jobs.push({ type: "balance_due", when: at(b.balance_due_date) });
    jobs.push({ type: "balance_overdue", when: at(addDays(b.balance_due_date, 3)) });
  }
  if (jobs.length) await admin().from("email_jobs").upsert(jobs.map((j) => ({ booking_id: b.id, type: j.type, scheduled_for: j.when })), { onConflict: "booking_id,type", ignoreDuplicates: true });
}

/**
 * Makes the payouts table match what the host is owed right now. Used after every payment and
 * refund. Released money that's no longer owed is reversed from the host's Stripe account.
 */
export async function rebalancePayouts(bookingId: string): Promise<void> {
  const db = admin();
  const b = (await loadBooking({ id: bookingId }))!;
  const active = b.status === "confirmed" || b.status === "completed";
  for (const pay of b.payments.filter((x) => ["paid", "partially_refunded", "refunded"].includes(x.status))) {
    const split = splitPayment({
      amount: pay.amount_pence, refunded: pay.amount_refunded_pence, kind: pay.kind, bookingTotal: b.total_pence,
      balanceRule: b.balance_rule, bookingActive: active, commissionRate: Number(b.commission_rate), intlCardFee: env.rates.intlCardFee,
      region: pay.card_region ?? "uk",
    });
    const mine = b.payouts.filter((x) => x.payment_id === pay.id);
    const released = mine.filter((x) => x.status === "released").reduce((s, x) => s + x.amount_pence - x.reversed_pence, 0);
    const stale = mine.filter((x) => x.status === "scheduled" || x.status === "failed").map((x) => x.id);
    if (stale.length) await db.from("payouts").update({ status: "cancelled" }).in("id", stale);

    if (split.host < released) {
      let back = released - split.host;
      for (const x of mine.filter((y) => y.status === "released")) {
        const amt = Math.min(back, x.amount_pence - x.reversed_pence);
        if (amt <= 0) continue;
        if (x.stripe_transfer_id && isConfigured.stripe()) {
          await stripe().transfers.createReversal(x.stripe_transfer_id, { amount: amt }, { idempotencyKey: `rev-${x.id}-${x.reversed_pence + amt}` });
        }
        await db.from("payouts").update({ reversed_pence: x.reversed_pence + amt }).eq("id", x.id);
        back -= amt;
      }
      continue;
    }
    const remaining = split.host - released;
    if (remaining <= 0) continue;
    const rows = payoutSchedule({ host: remaining, start: b.date.start_date, end: addDays(b.date.end_date, b.extra_nights ?? 0), paidOn: (pay.paid_at ?? pay.created_at).slice(0, 10), rates: env.rates });
    const part = (n: number, of: number) => (split.host ? Math.round((n / split.host) * of) : 0);
    await db.from("payouts").insert(rows.map((r) => ({
      booking_id: b.id, payment_id: pay.id, host_id: b.host_id, kind: r.kind, amount_pence: r.amount,
      commission_pence: part(r.amount, split.commission), card_fee_pence: part(r.amount, split.cardFee), release_date: r.releaseDate,
    })));
  }
}

/** After move_booking(): new payout dates, new reminder emails, a fresh pre-arrival form, and tell both sides. */
export async function afterMove(bookingId: string): Promise<void> {
  const db = admin();
  await rebalancePayouts(bookingId);
  // Flight times and the room were for the old dates.
  await db.from("booking_guest_info").update({ arrival_local: null, departure_local: null, flight_number: null, room_id: null, pre_arrival_form_status: "sent" }).eq("booking_id", bookingId);
  await db.from("email_jobs").delete().eq("booking_id", bookingId);
  const b = (await loadBooking({ id: bookingId }))!;
  await scheduleEmails(b);
  const when = dateRange(b.date.start_date, addDays(b.date.end_date, b.extra_nights ?? 0));
  await notify.guestMoved(await emailOf(b.guest_id), b.retreat.title, b.ref, when, b.balance_due_date);
  await notify.hostMoved(await emailOf(b.host.user_id), b.retreat.title, b.ref, when);
}

/** Cancel and refund. Returns the amount refunded. */
export async function cancelBooking(b: FullBooking, by: "guest" | "host" | "moderator", reason?: string): Promise<number> {
  if (!["confirmed", "pending_payment"].includes(b.status)) throw new Error("This booking can’t be cancelled");
  if (by === "guest" && b.date.start_date <= today()) throw new Error("The retreat has started. Please contact us instead.");
  const db = admin();
  const paidList = b.payments.filter((x) => x.status === "paid" || x.status === "partially_refunded");
  const held = paidList.reduce((s, x) => s + x.amount_pence - x.amount_refunded_pence, 0);
  const { refund } = refundFor({ policy: b.cancellation_policy, startDate: b.date.start_date, paid: held, cancelledBy: by, coolingOffUntil: b.cooling_off_until });

  let left = refund;
  for (const pay of [...paidList].reverse()) {
    if (left <= 0) break;
    const amt = Math.min(left, pay.amount_pence - pay.amount_refunded_pence);
    if (amt <= 0) continue;
    if (pay.stripe_payment_intent) {
      await stripe().refunds.create({ payment_intent: pay.stripe_payment_intent, amount: amt, metadata: { ref: b.ref } }, { idempotencyKey: `refund-${pay.id}-${pay.amount_refunded_pence + amt}` });
    }
    const total = pay.amount_refunded_pence + amt;
    await db.from("payments").update({ amount_refunded_pence: total, status: total >= pay.amount_pence ? "refunded" : "partially_refunded" }).eq("id", pay.id);
    left -= amt;
  }
  for (const pay of b.payments.filter((x) => x.status === "pending")) {
    if (pay.stripe_session_id) await stripe().checkout.sessions.expire(pay.stripe_session_id).catch(() => undefined);
    await db.from("payments").update({ status: "cancelled" }).eq("id", pay.id);
  }
  await db.from("bookings").update({
    status: "cancelled", cancelled_by: by, cancelled_at: new Date().toISOString(), cancel_reason: reason ?? null,
    amount_refunded_pence: b.amount_refunded_pence + refund,
  }).eq("id", b.id);
  await db.from("email_jobs").update({ cancelled_at: new Date().toISOString() }).eq("booking_id", b.id).is("sent_at", null);
  await rebalancePayouts(b.id);

  await notify.guestCancelled(await emailOf(b.guest_id), b.retreat.title, b.ref, refund, by === "guest" ? undefined : reason);
  await notify.hostCancelled(await emailOf(b.host.user_id), b.retreat.title, b.ref);
  return refund;
}

/** Hourly job: send the host their share for payouts that are due. */
export async function releaseDuePayouts(): Promise<{ released: number; problems: string[] }> {
  const db = admin();
  const { data } = await db.from("payouts").select("*, booking:bookings(ref, on_hold, status), host:hosts(name, stripe_account_id, payouts_enabled), payment:payments(stripe_charge_id)")
    .eq("status", "scheduled").lte("release_date", today()).limit(200);
  let released = 0;
  const problems: string[] = [];
  for (const row of data ?? []) {
    const x = row as Payout & { booking: { ref: string; on_hold: boolean }; host: { name: string; stripe_account_id: string | null; payouts_enabled: boolean }; payment: { stripe_charge_id: string | null } };
    if (x.booking.on_hold) continue;
    if (!isConfigured.stripe()) {
      if (simulatePayments()) {
        await db.from("payouts").update({ status: "released", released_at: new Date().toISOString(), error: "Demo: simulated, no Stripe" }).eq("id", x.id);
        released++;
      }
      continue;
    }
    if (!x.host.stripe_account_id || !x.host.payouts_enabled) { problems.push(`${x.booking.ref}: ${x.host.name} hasn’t finished payout set-up`); continue; }
    try {
      const t = await stripe().transfers.create({
        amount: x.amount_pence, currency: "gbp", destination: x.host.stripe_account_id, transfer_group: x.booking.ref,
        ...(x.payment.stripe_charge_id ? { source_transaction: x.payment.stripe_charge_id } : {}),
        metadata: { payout_id: x.id, kind: x.kind },
      }, { idempotencyKey: `payout-${x.id}` });
      await db.from("payouts").update({ status: "released", stripe_transfer_id: t.id, released_at: new Date().toISOString(), error: null }).eq("id", x.id);
      released++;
    } catch (e) {
      const msg = (e as Error).message;
      await db.from("payouts").update({ error: msg }).eq("id", x.id);
      problems.push(`${x.booking.ref}: ${msg}`);
    }
  }
  // Bookings whose retreat (and any extra nights) has ended become completed.
  const { data: past } = await db.from("bookings").select("id, extra_nights, date:retreat_dates!inner(end_date)").eq("status", "confirmed").lt("date.end_date", today());
  const ended = (past ?? []).filter((x) => addDays((x.date as unknown as { end_date: string }).end_date, x.extra_nights ?? 0) < today());
  if (ended.length) await db.from("bookings").update({ status: "completed" }).in("id", ended.map((r) => r.id));
  if (problems.length) {
    await notify.moderators(await moderatorEmails(), "Payouts need attention", "/moderate/bookings", `${problems.length} payout(s) couldn’t be released. Open the bookings page for details.`);
  }
  return { released, problems };
}

/** Hourly job: send scheduled emails. */
export async function runEmailJobs(): Promise<number> {
  const db = admin();
  const { data } = await db.from("email_jobs").select("*").is("sent_at", null).is("cancelled_at", null).lte("scheduled_for", new Date().toISOString()).limit(100);
  let sent = 0;
  for (const job of data ?? []) {
    const b = await loadBooking({ id: job.booking_id });
    if (!b || b.status !== "confirmed") { await db.from("email_jobs").update({ cancelled_at: new Date().toISOString() }).eq("id", job.id); continue; }
    const to = await emailOf(b.guest_id);
    const owed = b.total_pence - b.amount_paid_pence;
    try {
      if (job.type === "pre_arrival_reminder") {
        const { data: info } = await db.from("booking_guest_info").select("pre_arrival_form_status").eq("booking_id", b.id).maybeSingle();
        if (info?.pre_arrival_form_status !== "completed") await notify.preArrival(to, b.retreat.title, b.ref);
      } else if (job.type.startsWith("balance") && owed > 0 && b.balance_due_date) {
        const due = new Date(b.balance_due_date + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
        await notify.balanceReminder(to, b.retreat.title, b.ref, owed, due, job.type === "balance_overdue");
        if (job.type === "balance_overdue") {
          await notify.moderators(await moderatorEmails(), `Balance overdue: ${b.ref}`, "/moderate/bookings?tab=overdue", "A guest's balance is 3 days overdue.");
        }
      }
      await db.from("email_jobs").update({ sent_at: new Date().toISOString() }).eq("id", job.id);
      sent++;
    } catch (e) {
      await db.from("email_jobs").update({ error: (e as Error).message }).eq("id", job.id);
    }
  }
  return sent;
}

/** Hourly job: release places from checkouts that were never paid. */
export async function expireStaleCheckouts(): Promise<number> {
  const { data } = await admin().from("bookings").update({ status: "expired" }).eq("status", "pending_payment")
    .lt("created_at", new Date(Date.now() - 65 * 60_000).toISOString()).select("id");
  return data?.length ?? 0;
}
