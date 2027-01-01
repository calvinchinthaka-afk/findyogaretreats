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

/** Money code never carries on after a failed read or write: Stripe and the hourly job try again. */
function must<T>(x: { data: T; error: { message: string } | null }): T {
  if (x.error) throw new Error(x.error.message);
  return x.data;
}

/** Refunds, payouts and moves for one booking run one at a time. */
async function withMoneyLock<T>(bookingId: string, job: () => Promise<T>): Promise<T> {
  const db = admin();
  for (let i = 0; !must(await db.rpc("take_money_lock", { p_booking: bookingId })); i++) {
    if (i >= 15) throw new Error("This booking is being updated. Please try again in a minute.");
    await new Promise((ok) => setTimeout(ok, 500));
  }
  try { return await job(); } finally { await db.from("bookings").update({ money_lock: null }).eq("id", bookingId); }
}

export async function loadBooking(by: { id?: string; ref?: string }): Promise<FullBooking | null> {
  let q = admin().from("bookings").select("*, retreat:retreats(*), host:hosts(*), date:retreat_dates(*), payments(*), payouts(*)");
  q = by.id ? q.eq("id", by.id) : q.eq("ref", by.ref!);
  const data = must(await q.maybeSingle());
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

/** Puts a gift voucher's money back, if the payment it was set aside for never finished. */
const releaseVoucher = async (paymentId: string) => { must(await admin().rpc("release_voucher", { p_payment: paymentId })); };
export const VOUCHER_CHANGED = "Your voucher’s balance has changed. Please check the amount and try again.";

/** Starts a Stripe Checkout for the deposit, full payment or balance. Returns where to send the guest. A gift voucher pays its part first. */
export async function startCheckout(b: FullBooking, kind: "deposit" | "full" | "balance", voucher?: { id: string; pence: number }): Promise<string> {
  let amount = kind === "balance" ? b.total_pence - b.amount_paid_pence : b.deposit_pence;
  if (amount <= 0) throw new Error("Nothing to pay");
  await closeCheckouts(b); // one open checkout at a time, so a balance can't be paid twice
  const db = admin();
  const back = `${env.siteUrl}/booking/${b.ref}`;
  let fromVoucher: string | null = null;
  if (voucher && voucher.pence > 0) {
    const { data, error } = await db.rpc("hold_voucher", { p_voucher: voucher.id, p_booking: b.id, p_kind: kind, p_amount: voucher.pence });
    if (error) throw new Error(/voucher_changed/.test(error.message) ? VOUCHER_CHANGED : error.message);
    fromVoucher = data as string;
    amount -= voucher.pence;
    if (amount <= 0) { await markPaymentPaid(fromVoucher, { cardCountry: "GB" }); return `${back}?paid=1`; }
  }
  const { data: pay, error } = await db.from("payments").insert({ booking_id: b.id, kind, amount_pence: amount, ...(fromVoucher ? { voucher_payment_id: fromVoucher } : {}) }).select("*").single<Payment>();
  if (error) throw error;

  if (simulatePayments()) {
    await markPaymentPaid(pay.id, { cardCountry: "GB" });
    return `${back}?paid=1&demo=1`;
  }

  const label = kind === "balance" ? "Balance" : kind === "full" ? "Full payment" : "Deposit";
  const guestEmail = await emailOf(b.guest_id);
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    allowed_payment_method_types: ["card"], // Apple Pay and Google Pay count as cards; slower methods would leave a place unpaid for days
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
  must(await db.from("payments").update({ stripe_session_id: session.id }).eq("id", pay.id));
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
  const pay = must(await db.from("payments").select("*").eq("id", paymentId).maybeSingle<Payment>());
  if (!pay) return;
  const b = (await loadBooking({ id: pay.booking_id }))!;
  const now = new Date();
  // One database step settles the payment, the booking and the place. Safe to call twice.
  const settle = async (x: Payment, how: typeof o) => must(await db.rpc("record_payment", { p: {
    payment_id: x.id, intent_id: how.intentId ?? null, charge_id: how.chargeId ?? null, card_country: how.cardCountry, card_region: cardRegion(how.cardCountry),
    cooling_off_until: coolingOffUntil(now, b.date.start_date),
  } })) as "confirmed" | "added" | "already" | "refund";
  // A voucher payment keeps the charge the voucher was bought with, so the host can be paid from it.
  const outcome = await settle(pay, pay.voucher_id ? { chargeId: pay.stripe_charge_id, cardCountry: "GB" } : o);
  const beside = b.payments.find((x) => x.id === pay.voucher_payment_id && x.status === "pending"); // the voucher's part of the same payment
  if (outcome === "refund") {
    if (beside) await releaseVoucher(beside.id);
    return pay.voucher_id ? releaseVoucher(pay.id) : refundUnplaced(b, pay, o.intentId);
  }
  if (beside && (await settle(beside, { chargeId: beside.stripe_charge_id, cardCountry: "GB" })) === "refund") await releaseVoucher(beside.id);
  // Called again after a failure part-way: finish what's missing, otherwise there's nothing to do.
  if (outcome === "already" && (b.payouts.some((x) => x.payment_id === pay.id) || !["confirmed", "completed"].includes(b.status))) return;
  await withMoneyLock(b.id, () => rebalancePayouts(b.id));

  const guestEmail = await emailOf(b.guest_id);
  if (pay.kind === "balance") {
    must(await db.from("email_jobs").update({ cancelled_at: now.toISOString() }).eq("booking_id", b.id).like("type", "balance%").is("sent_at", null));
    await notify.balancePaid(guestEmail, b.retreat.title, b.ref);
    return;
  }
  const fresh = (await loadBooking({ id: b.id }))!;
  await scheduleEmails(fresh);
  // Whoever moves the form from "not sent" sends the confirmation, so it goes out once.
  const mine = must(await db.from("booking_guest_info").update({ pre_arrival_form_status: "sent" }).eq("booking_id", b.id).eq("pre_arrival_form_status", "not_sent").select("booking_id"));
  if (!mine?.length) return;
  await bookingConfirmed({
    ref: b.ref, retreatTitle: b.retreat.title, startDate: b.date.start_date, endDate: addDays(b.date.end_date, b.extra_nights ?? 0), extras: bookedLines(b), total: b.total_pence,
    paid: fresh.amount_paid_pence, deposit: b.deposit_pence, balanceDueDate: b.balance_due_date, balanceRule: b.balance_rule,
    policy: b.cancellation_policy, coolingOffUntil: fresh.cooling_off_until, email: guestEmail, hostEmail: await emailOf(b.host.user_id),
  });
}

/** Paid after the booking was cancelled, the place was sold, or twice over: the guest gets all of it back. */
async function refundUnplaced(b: FullBooking, pay: Payment, intentId?: string) {
  if (intentId) await stripe().refunds.create({ payment_intent: intentId, metadata: { ref: b.ref } }, { idempotencyKey: `refund-${pay.id}-${pay.amount_pence}` });
  const done = must(await admin().from("payments").update({ status: "refunded", amount_refunded_pence: pay.amount_pence, stripe_payment_intent: intentId ?? null, paid_at: new Date().toISOString() })
    .eq("id", pay.id).neq("status", "refunded").select("id"));
  if (done?.length) await notify.paymentReturned(await emailOf(b.guest_id), b.retreat.title, b.ref, pay.amount_pence);
}

/** Closes checkouts still open for this booking, so none can be paid later. False if one couldn't be closed (it may just have been paid). */
async function closeCheckouts(b: FullBooking): Promise<boolean> {
  let all = true;
  const open = b.payments.filter((x) => x.status === "pending");
  for (const pay of open.filter((x) => !x.voucher_id)) {
    try { if (pay.stripe_session_id) await stripe().checkout.sessions.expire(pay.stripe_session_id); } catch { all = false; continue; }
    must(await admin().from("payments").update({ status: "cancelled" }).eq("id", pay.id).eq("status", "pending"));
  }
  if (all) for (const pay of open.filter((x) => x.voucher_id)) await releaseVoucher(pay.id);
  return all;
}

/** A guest who left Stripe and tries again shouldn't be blocked by their own unpaid place. */
export async function releaseOwnHold(guestId: string, dateId: string): Promise<void> {
  const held = must(await admin().from("bookings").select("id").eq("guest_id", guestId).eq("retreat_date_id", dateId).eq("status", "pending_payment"));
  for (const x of held ?? []) {
    const b = await loadBooking({ id: x.id });
    if (b && (await closeCheckouts(b))) must(await admin().from("bookings").update({ status: "expired" }).eq("id", b.id).eq("status", "pending_payment"));
  }
}

/** Stripe webhook: the checkout timed out, so the held place is released. */
export async function onCheckoutExpired(session: Stripe.Checkout.Session): Promise<void> {
  const paymentId = session.metadata?.payment_id;
  if (!paymentId) return;
  const db = admin();
  const { data: pay } = await db.from("payments").update({ status: "cancelled" }).eq("id", paymentId).eq("status", "pending").select("*").maybeSingle<Payment>();
  if (pay?.voucher_payment_id) await releaseVoucher(pay.voucher_payment_id);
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
  const stuck: string[] = [];
  const active = b.status === "confirmed" || b.status === "completed";
  const settled = b.payments.filter((x) => ["paid", "partially_refunded", "refunded"].includes(x.status));
  const deposits = settled.filter((x) => x.kind === "deposit").reduce((s, x) => s + x.amount_pence, 0);
  for (const pay of settled) {
    const split = splitPayment({
      amount: pay.amount_pence, refunded: pay.amount_refunded_pence, kind: pay.kind, bookingTotal: b.total_pence,
      balanceRule: b.balance_rule, bookingActive: active, commissionRate: Number(b.commission_rate), intlCardFee: env.rates.intlCardFee,
      region: pay.card_region ?? "uk", share: pay.kind === "deposit" ? pay.amount_pence / deposits : 1,
    });
    const mine = b.payouts.filter((x) => x.payment_id === pay.id);
    const released = mine.filter((x) => x.status === "released").reduce((s, x) => s + x.amount_pence - x.reversed_pence, 0);
    const stale = mine.filter((x) => x.status === "scheduled" || x.status === "failed").map((x) => x.id);
    if (stale.length) must(await db.from("payouts").update({ status: "cancelled" }).in("id", stale));

    if (split.host < released) {
      let back = released - split.host;
      for (const x of mine.filter((y) => y.status === "released")) {
        const amt = Math.min(back, x.amount_pence - x.reversed_pence);
        if (amt <= 0) continue;
        if (x.stripe_transfer_id && isConfigured.stripe()) {
          // Stripe refuses when the host's balance is too low. The guest's refund still stands, and our team is told.
          try { await stripe().transfers.createReversal(x.stripe_transfer_id, { amount: amt }, { idempotencyKey: `rev-${x.id}-${x.reversed_pence + amt}` }); }
          catch (e) {
            const why = `Couldn’t take back £${(amt / 100).toFixed(2)}: ${(e as Error).message}`;
            await db.from("payouts").update({ error: why }).eq("id", x.id);
            stuck.push(why);
            continue;
          }
        }
        must(await db.from("payouts").update({ reversed_pence: x.reversed_pence + amt, error: null }).eq("id", x.id));
        back -= amt;
      }
      continue;
    }
    const remaining = split.host - released;
    if (remaining <= 0) continue;
    const rows = payoutSchedule({ host: remaining, start: b.date.start_date, end: addDays(b.date.end_date, b.extra_nights ?? 0), paidOn: (pay.paid_at ?? pay.created_at).slice(0, 10), rates: env.rates });
    const part = (n: number, of: number) => (split.host ? Math.round((n / split.host) * of) : 0);
    must(await db.from("payouts").insert(rows.map((r) => ({
      booking_id: b.id, payment_id: pay.id, host_id: b.host_id, kind: r.kind, amount_pence: r.amount,
      commission_pence: part(r.amount, split.commission), card_fee_pence: part(r.amount, split.cardFee), release_date: r.releaseDate,
    }))));
  }
  if (stuck.length) await notify.moderators(await moderatorEmails("bookings"), `Money to recover: ${b.ref}`, "/moderate/bookings", `The host was already paid and Stripe couldn’t take it back. ${stuck.join(" ")}`);
}

/** After move_booking(): new payout dates, new reminder emails, a fresh pre-arrival form, and tell both sides. */
export async function afterMove(bookingId: string): Promise<void> {
  const db = admin();
  await withMoneyLock(bookingId, () => rebalancePayouts(bookingId));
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
export async function cancelBooking(given: FullBooking, by: "guest" | "host" | "moderator", reason?: string): Promise<number> {
  const { b, refund, toVoucher } = await withMoneyLock(given.id, () => cancelAndRefund(given.id, by, reason));
  await notify.guestCancelled(await emailOf(b.guest_id), b.retreat.title, b.ref, refund, by === "guest" ? undefined : reason, toVoucher);
  await notify.hostCancelled(await emailOf(b.host.user_id), b.retreat.title, b.ref);
  return refund;
}

async function cancelAndRefund(id: string, by: "guest" | "host" | "moderator", reason?: string): Promise<{ b: FullBooking; refund: number; toVoucher: number }> {
  const b = (await loadBooking({ id }))!;
  if (!["confirmed", "pending_payment"].includes(b.status)) throw new Error("This booking can’t be cancelled");
  if (by === "guest" && b.date.start_date <= today()) throw new Error("The retreat has started. Please contact us instead.");
  const db = admin();
  const paidList = b.payments.filter((x) => x.status === "paid" || x.status === "partially_refunded");
  const held = paidList.reduce((s, x) => s + x.amount_pence - x.amount_refunded_pence, 0);
  const { refund } = refundFor({ policy: b.cancellation_policy, startDate: b.date.start_date, paid: held, cancelledBy: by, coolingOffUntil: b.cooling_off_until });

  let left = refund, toVoucher = 0;
  for (const pay of [...paidList].reverse()) {
    if (left <= 0) break;
    const amt = Math.min(left, pay.amount_pence - pay.amount_refunded_pence);
    if (amt <= 0) continue;
    if (pay.voucher_id) { // back on the voucher it came from
      if (!must(await db.rpc("return_to_voucher", { p_payment: pay.id, p_amount: amt, p_already: pay.amount_refunded_pence }))) throw new Error("This booking has just changed. Please try again.");
      left -= amt; toVoucher += amt;
      continue;
    }
    if (pay.stripe_payment_intent) {
      await stripe().refunds.create({ payment_intent: pay.stripe_payment_intent, amount: amt, metadata: { ref: b.ref } }, { idempotencyKey: `refund-${pay.id}-${pay.amount_refunded_pence + amt}` });
    }
    const total = pay.amount_refunded_pence + amt;
    must(await db.from("payments").update({ amount_refunded_pence: total, status: total >= pay.amount_pence ? "refunded" : "partially_refunded" }).eq("id", pay.id));
    left -= amt;
  }
  // If a checkout is paid at this very moment, record_payment sees the cancellation and it is refunded in full.
  await closeCheckouts(b);
  must(await db.from("bookings").update({
    status: "cancelled", cancelled_by: by, cancelled_at: new Date().toISOString(), cancel_reason: reason ?? null,
    amount_refunded_pence: b.amount_refunded_pence + refund,
  }).eq("id", b.id));
  await db.from("email_jobs").update({ cancelled_at: new Date().toISOString() }).eq("booking_id", b.id).is("sent_at", null);
  await rebalancePayouts(b.id);
  return { b, refund, toVoucher };
}

/** Hourly job: send the host their share for payouts that are due. */
export async function releaseDuePayouts(): Promise<{ released: number; problems: string[] }> {
  const db = admin();
  const { data } = await db.from("payouts").select("*, booking:bookings(ref, on_hold, status), host:hosts(name, stripe_account_id, payouts_enabled), payment:payments(stripe_charge_id)")
    .eq("status", "scheduled").lte("release_date", today()).order("release_date").limit(200);
  let released = 0;
  const problems: string[] = [];
  let news = 0; // problems our team hasn't been emailed about yet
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
    const problem = async (msg: string) => {
      problems.push(`${x.booking.ref}: ${msg}`);
      if (x.error !== msg) { news++; await db.from("payouts").update({ error: msg }).eq("id", x.id); }
    };
    if (!x.host.stripe_account_id || !x.host.payouts_enabled) { await problem(`${x.host.name} hasn’t finished payout set-up`); continue; }
    try {
      await withMoneyLock(x.booking_id, async () => {
        // A cancellation or a hold may have changed things since the list was read.
        const still = must(await db.from("payouts").select("status, booking:bookings(on_hold)").eq("id", x.id).single()) as unknown as { status: string; booking: { on_hold: boolean } };
        if (still.status !== "scheduled" || still.booking.on_hold) return;
        const t = await stripe().transfers.create({
          amount: x.amount_pence, currency: "gbp", destination: x.host.stripe_account_id!, transfer_group: x.booking.ref,
          ...(x.payment.stripe_charge_id ? { source_transaction: x.payment.stripe_charge_id } : {}),
          metadata: { payout_id: x.id, kind: x.kind },
        }, { idempotencyKey: `payout-${x.id}` });
        must(await db.from("payouts").update({ status: "released", stripe_transfer_id: t.id, released_at: new Date().toISOString(), error: null }).eq("id", x.id));
        released++;
      });
    } catch (e) { await problem((e as Error).message); }
  }
  // Bookings whose retreat (and any extra nights) has ended become completed.
  const { data: past } = await db.from("bookings").select("id, extra_nights, date:retreat_dates!inner(end_date)").eq("status", "confirmed").lt("date.end_date", today());
  const ended = (past ?? []).filter((x) => addDays((x.date as unknown as { end_date: string }).end_date, x.extra_nights ?? 0) < today());
  if (ended.length) await db.from("bookings").update({ status: "completed" }).in("id", ended.map((r) => r.id));
  if (news) {
    await notify.moderators(await moderatorEmails("bookings"), "Payouts need attention", "/moderate/bookings", `${problems.length} payout(s) couldn’t be released. Open the bookings page for details.`);
  }
  return { released, problems };
}

/** Hourly job: send scheduled emails. */
export async function runEmailJobs(): Promise<number> {
  const db = admin();
  const { data } = await db.from("email_jobs").select("*").is("sent_at", null).is("cancelled_at", null).lte("scheduled_for", new Date().toISOString()).order("scheduled_for").limit(100);
  let sent = 0;
  for (const job of data ?? []) {
    const b = await loadBooking({ id: job.booking_id });
    if (!b || b.status !== "confirmed") { await db.from("email_jobs").update({ cancelled_at: new Date().toISOString() }).eq("id", job.id); continue; }
    const owed = b.total_pence - b.amount_paid_pence;
    try {
      const to = await emailOf(b.guest_id);
      let ok = true;
      if (job.type === "pre_arrival_reminder") {
        const { data: info } = await db.from("booking_guest_info").select("pre_arrival_form_status").eq("booking_id", b.id).maybeSingle();
        if (info?.pre_arrival_form_status !== "completed") ok = await notify.preArrival(to, b.retreat.title, b.ref);
      } else if (job.type.startsWith("balance") && owed > 0 && b.balance_due_date) {
        const due = new Date(b.balance_due_date + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
        ok = await notify.balanceReminder(to, b.retreat.title, b.ref, owed, due, job.type === "balance_overdue");
        if (ok && job.type === "balance_overdue") {
          await notify.moderators(await moderatorEmails("bookings"), `Balance overdue: ${b.ref}`, "/moderate/bookings?tab=overdue", "A guest's balance is 3 days overdue.");
        }
      }
      if (!ok) throw new Error("The email service refused it"); // stays in the queue for the next hour
      await db.from("email_jobs").update({ sent_at: new Date().toISOString(), error: null }).eq("id", job.id);
      sent++;
    } catch (e) {
      await db.from("email_jobs").update({ error: (e as Error).message }).eq("id", job.id);
    }
  }
  return sent;
}

/** Hourly job: release places from checkouts that were never paid. */
/** Voucher money set aside for a payment nobody finished, in case Stripe's message about it never came. */
export async function freeVouchers(): Promise<number> {
  if (!env.giftVouchers) return 0;
  const old = must(await admin().from("payments").select("id, booking_id").eq("status", "pending").not("voucher_id", "is", null).lt("created_at", new Date(Date.now() - 2 * 3600_000).toISOString()).limit(100));
  let freed = 0;
  for (const x of old ?? []) {
    const card = (await loadBooking({ id: x.booking_id }))?.payments.find((y) => y.voucher_payment_id === x.id);
    const session = card?.stripe_session_id ? await stripe().checkout.sessions.retrieve(card.stripe_session_id) : null;
    if (session?.payment_status === "paid") { await onCheckoutCompleted(session); continue; }
    if (session?.status === "open") continue;
    await releaseVoucher(x.id); freed++;
  }
  return freed;
}

export async function expireStaleCheckouts(): Promise<number> {
  const { data } = await admin().from("bookings").update({ status: "expired" }).eq("status", "pending_payment")
    .lt("created_at", new Date(Date.now() - 65 * 60_000).toISOString()).select("id");
  return data?.length ?? 0;
}
