import "server-only";
import type Stripe from "stripe";
import { admin } from "./supabase/server";
import { stripe } from "./stripe";
import { env } from "./env";
import { sendEmail, button, rows, p } from "./email";
import { moderatorEmails } from "./auth";
import { addDays, dateRange, esc, longDate, money, today } from "./format";
import { refundFor, refundLine } from "./policy";
import type { Booking, Host, Payment, Retreat, RetreatDate, Room } from "./types";

/*
 * HOW THE MONEY FLOWS ("escrow")
 * 1. The guest pays FindYogaRetreats through Stripe Checkout (deposit, or the full price when the
 *    retreat is close). For "request to book" retreats the card is only authorised; the host has
 *    6 days to accept (we capture) or decline (we release the hold).
 * 2. The money stays in FindYogaRetreats' Stripe balance. Nobody can touch it until the retreat starts.
 * 3. The balance is paid the same way before `balance_due_date` (we email reminders).
 * 4. ESCROW_RELEASE_DELAY_DAYS after the start date, the daily job transfers each payment to the
 *    host's Stripe account minus our commission. Moderators can put a booking on hold to stop this.
 * 5. Cancellations refund the guest by the policy snapshot saved on the booking.
 */

export interface FullBooking extends Booking {
  retreat: Retreat; host: Host; date: RetreatDate; room: Room; payments: Payment[];
}

export async function loadBooking(by: { id?: string; ref?: string }): Promise<FullBooking | null> {
  const db = admin();
  let q = db.from("bookings").select("*, retreat:retreats(*), host:hosts(*), date:retreat_dates(*), room:retreat_rooms(*), payments(*)");
  q = by.id ? q.eq("id", by.id) : q.eq("ref", by.ref!);
  const { data } = await q.maybeSingle();
  if (!data) return null;
  (data.payments as Payment[]).sort((a, b) => a.created_at.localeCompare(b.created_at));
  return data as FullBooking;
}

export function newRef(): string {
  const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return `FYR-${s}`;
}

export { priceFor } from "./pricing";

const statusUrl = (b: Booking) => `${env.siteUrl}/booking/${b.ref}`;

/** Starts a Stripe Checkout for the next amount owed. Returns the URL to send the guest to. */
export async function createCheckout(b: FullBooking, kind: "deposit" | "full" | "balance"): Promise<string> {
  const amount = kind === "balance" ? b.total - b.amount_paid : b.deposit;
  if (amount <= 0) throw new Error("Nothing to pay");
  const db = admin();
  const { data: pay, error } = await db.from("payments")
    .insert({ booking_id: b.id, kind, amount, currency: b.currency }).select("*").single<Payment>();
  if (error) throw error;

  const manual = kind !== "balance" && b.retreat.booking_mode === "request";
  const label = kind === "balance" ? "Balance" : kind === "full" ? "Full payment" : "Deposit";
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    customer_email: b.email,
    client_reference_id: b.id,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: b.currency,
        unit_amount: amount,
        product_data: {
          name: `${label}: ${b.retreat.title}`,
          description: `${dateRange(b.date.start_date, b.date.end_date)} · ${b.room.name} · ${b.guests} guest${b.guests > 1 ? "s" : ""} · ${b.ref}`,
        },
      },
    }],
    payment_intent_data: {
      capture_method: manual ? "manual" : "automatic",
      description: `${b.ref} ${label.toLowerCase()}`,
      transfer_group: b.ref,
      metadata: { booking_id: b.id, payment_id: pay.id, ref: b.ref },
    },
    metadata: { booking_id: b.id, payment_id: pay.id, ref: b.ref },
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
    success_url: `${statusUrl(b)}?paid=1`,
    cancel_url: kind === "balance" ? statusUrl(b) : `${env.siteUrl}/retreats/${b.retreat.slug}?cancelled=1`,
  });
  await db.from("payments").update({ stripe_session_id: session.id }).eq("id", pay.id);
  return session.url!;
}

/** Stripe webhook: checkout.session.completed */
export async function onCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
  const paymentId = session.metadata?.payment_id;
  if (!paymentId) return;
  const db = admin();
  const { data: pay } = await db.from("payments").select("*").eq("id", paymentId).single<Payment>();
  if (!pay || pay.status !== "pending") return; // already handled (webhooks can repeat)

  const intent = await stripe().paymentIntents.retrieve(session.payment_intent as string);
  const authorizedOnly = intent.status === "requires_capture";
  await db.from("payments").update({
    status: authorizedOnly ? "authorized" : "paid",
    stripe_payment_intent: intent.id,
    stripe_charge_id: typeof intent.latest_charge === "string" ? intent.latest_charge : intent.latest_charge?.id ?? null,
  }).eq("id", pay.id);

  const b = (await loadBooking({ id: pay.booking_id }))!;
  if (authorizedOnly) {
    await db.from("bookings").update({ status: "requested" }).eq("id", b.id);
    await emailRequest(b, pay.amount);
    return;
  }
  const paid = b.amount_paid + pay.amount;
  const wasConfirmed = b.status === "confirmed";
  await db.from("bookings").update({ amount_paid: paid, status: b.status === "completed" ? "completed" : "confirmed" }).eq("id", b.id);
  if (pay.kind === "balance") {
    await sendEmail(b.email, `Balance paid for ${b.retreat.title}`, p(`Thanks ${esc(b.first_name)}, we’ve received ${money(pay.amount, b.currency)}. Your retreat is now fully paid.`) + button(statusUrl(b), "View booking"));
  } else if (!wasConfirmed) {
    await emailConfirmed({ ...b, amount_paid: paid, status: "confirmed" });
  }
}

/** Stripe webhook: checkout.session.expired → the place is released. */
export async function onCheckoutExpired(session: Stripe.Checkout.Session): Promise<void> {
  const paymentId = session.metadata?.payment_id;
  if (!paymentId) return;
  const db = admin();
  const { data: pay } = await db.from("payments").update({ status: "cancelled" }).eq("id", paymentId).eq("status", "pending").select("*").maybeSingle<Payment>();
  if (pay && pay.kind !== "balance") {
    await db.from("bookings").update({ status: "expired" }).eq("id", pay.booking_id).eq("status", "pending_payment");
  }
}

/** Host accepts a request: capture the authorised card payment. */
export async function acceptRequest(b: FullBooking): Promise<void> {
  if (b.status !== "requested") throw new Error("This booking isn’t waiting for an answer");
  const pay = b.payments.find((x) => x.status === "authorized");
  if (!pay?.stripe_payment_intent) throw new Error("No card authorisation found");
  const intent = await stripe().paymentIntents.capture(pay.stripe_payment_intent);
  const db = admin();
  await db.from("payments").update({
    status: "paid",
    stripe_charge_id: typeof intent.latest_charge === "string" ? intent.latest_charge : intent.latest_charge?.id ?? pay.stripe_charge_id,
  }).eq("id", pay.id);
  const paid = b.amount_paid + pay.amount;
  await db.from("bookings").update({ status: "confirmed", amount_paid: paid }).eq("id", b.id);
  await emailConfirmed({ ...b, amount_paid: paid, status: "confirmed" });
}

/** Host declines a request (or it expires): release the card hold. */
export async function declineRequest(b: FullBooking, reason: "declined" | "expired"): Promise<void> {
  if (b.status !== "requested") throw new Error("This booking isn’t waiting for an answer");
  const db = admin();
  for (const pay of b.payments.filter((x) => x.status === "authorized")) {
    if (pay.stripe_payment_intent) await stripe().paymentIntents.cancel(pay.stripe_payment_intent).catch((e) => console.error(e));
    await db.from("payments").update({ status: "cancelled" }).eq("id", pay.id);
  }
  await db.from("bookings").update({ status: reason, cancelled_by: reason === "declined" ? "host" : "system", cancelled_at: new Date().toISOString() }).eq("id", b.id);
  await sendEmail(b.email, `Your request for ${b.retreat.title}`,
    p(`Hi ${esc(b.first_name)}, unfortunately ${esc(b.host.name)} ${reason === "declined" ? "can’t accept" : "didn’t reply in time to"} your request for ${dateRange(b.date.start_date, b.date.end_date)}.`) +
    p("We’ve released the hold on your card, so you haven’t been charged. Your bank may take a few days to show this.") +
    button(`${env.siteUrl}/search`, "Find another retreat"));
}

/** Cancel a confirmed booking and refund by its policy. Returns the amount refunded. */
export async function cancelBooking(b: FullBooking, by: "guest" | "host" | "moderator", reason?: string): Promise<number> {
  if (b.status === "requested") {
    await declineRequest(b, "declined");
    return 0;
  }
  if (!["confirmed", "pending_payment"].includes(b.status)) throw new Error("This booking can’t be cancelled");
  const unreleased = b.payments.filter((x) => (x.status === "paid" || x.status === "partially_refunded") && !x.released_at);
  const paidHeld = unreleased.reduce((s, x) => s + x.amount - x.amount_refunded, 0);
  const { refund } = refundFor({
    policy: b.cancellation_policy, freeDays: b.free_cancel_days, startDate: b.date.start_date,
    deposit: b.deposit, paid: paidHeld, cancelledBy: by,
  });

  // Refund newest payments first.
  const db = admin();
  let left = refund;
  for (const pay of [...unreleased].reverse()) {
    if (left <= 0) break;
    const amt = Math.min(left, pay.amount - pay.amount_refunded);
    if (amt <= 0 || !pay.stripe_payment_intent) continue;
    await stripe().refunds.create({ payment_intent: pay.stripe_payment_intent, amount: amt, metadata: { booking_id: b.id, ref: b.ref } });
    const newRefunded = pay.amount_refunded + amt;
    await db.from("payments").update({ amount_refunded: newRefunded, status: newRefunded >= pay.amount ? "refunded" : "partially_refunded" }).eq("id", pay.id);
    left -= amt;
  }
  // Unpaid checkouts can't be completed any more.
  for (const pay of b.payments.filter((x) => x.status === "pending" && x.stripe_session_id)) {
    await stripe().checkout.sessions.expire(pay.stripe_session_id!).catch(() => undefined);
  }
  await db.from("bookings").update({
    status: "cancelled", cancelled_by: by, cancelled_at: new Date().toISOString(), amount_refunded: b.amount_refunded + refund,
    hold_reason: reason ?? b.hold_reason,
  }).eq("id", b.id);

  const who = by === "guest" ? "You cancelled" : by === "host" ? `${esc(b.host.name)} cancelled` : "Our team cancelled";
  await sendEmail(b.email, `Booking cancelled: ${b.retreat.title}`,
    p(`${who} booking ${b.ref} (${dateRange(b.date.start_date, b.date.end_date)}).`) +
    rows([["Paid", money(paidHeld, b.currency)], ["Refund", money(refund, b.currency)]]) +
    p(refund ? "Refunds reach your card in 5–10 working days." : "Under the cancellation policy you agreed to, no refund is due.") +
    (reason ? p(`Reason: ${esc(reason)}`) : ""));
  const hostEmail = await hostEmailFor(b.host);
  await sendEmail(hostEmail, `Booking ${b.ref} cancelled`,
    p(`${who === "You cancelled" ? `${esc(b.first_name)} ${esc(b.last_name)} cancelled` : who} booking ${b.ref} for ${esc(b.retreat.title)}, ${dateRange(b.date.start_date, b.date.end_date)}, ${b.guests} guest(s).`) +
    p(`The place is available again. ${money(paidHeld - refund, b.currency)} stays with the booking and will be paid to you (minus commission) after the start date.`));
  return refund;
}

/** Daily job: pay hosts for retreats that have started. */
export async function releaseDuePayments(): Promise<{ released: number; skipped: string[] }> {
  const db = admin();
  const cutoff = addDays(today(), -env.releaseDelayDays);
  const { data } = await db.from("bookings")
    .select("id, ref, status, on_hold, date:retreat_dates!inner(start_date)")
    .in("status", ["confirmed", "cancelled"])
    .eq("on_hold", false)
    .lte("date.start_date", cutoff);
  let released = 0;
  const skipped: string[] = [];
  for (const row of data ?? []) {
    const b = (await loadBooking({ id: row.id }))!;
    const due = b.payments.filter((x) => (x.status === "paid" || x.status === "partially_refunded") && !x.released_at && x.amount > x.amount_refunded);
    if (!due.length) {
      if (b.status === "confirmed") await db.from("bookings").update({ status: "completed" }).eq("id", b.id);
      continue;
    }
    if (!b.host.stripe_account_id || !b.host.payouts_enabled) {
      skipped.push(`${b.ref}: ${b.host.name} has not finished payout setup`);
      continue;
    }
    for (const pay of due) {
      const net = pay.amount - pay.amount_refunded;
      const commission = Math.round(net * Number(b.commission_rate));
      const hostAmount = net - commission;
      try {
        const transfer = await stripe().transfers.create({
          amount: hostAmount,
          currency: pay.currency,
          destination: b.host.stripe_account_id,
          transfer_group: b.ref,
          ...(pay.stripe_charge_id ? { source_transaction: pay.stripe_charge_id } : {}),
          description: `${b.ref} ${b.retreat.title}`,
          metadata: { booking_id: b.id, payment_id: pay.id },
        }, { idempotencyKey: `release-${pay.id}` });
        await db.from("payments").update({ commission, host_amount: hostAmount, stripe_transfer_id: transfer.id, released_at: new Date().toISOString() }).eq("id", pay.id);
        released++;
      } catch (e) {
        skipped.push(`${b.ref}: ${(e as Error).message}`);
      }
    }
    if (b.status === "confirmed") await db.from("bookings").update({ status: "completed" }).eq("id", b.id);
  }
  if (skipped.length) {
    await sendEmail(await moderatorEmails(), "Payouts that need attention",
      p("These payouts couldn’t be released today:") + `<ul>${skipped.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` + button(`${env.siteUrl}/moderate/bookings`, "Open bookings"));
  }
  return { released, skipped };
}

/** Daily job: remind guests about balances, expire unanswered requests. */
export async function dailyHousekeeping(): Promise<{ reminders: number; expired: number }> {
  const db = admin();
  let reminders = 0, expired = 0;

  const soon = addDays(today(), 7);
  const { data: owing } = await db.from("bookings").select("id, total, amount_paid, balance_due_date, balance_reminded_at")
    .eq("status", "confirmed").not("balance_due_date", "is", null).lte("balance_due_date", soon);
  for (const row of owing ?? []) {
    if (row.amount_paid >= row.total) continue;
    if (row.balance_reminded_at && row.balance_reminded_at > addDays(today(), -5)) continue;
    const b = (await loadBooking({ id: row.id }))!;
    const owed = b.total - b.amount_paid;
    const overdue = b.balance_due_date! < today();
    await sendEmail(b.email, overdue ? `Your balance is overdue: ${b.retreat.title}` : `Your balance is due on ${longDate(b.balance_due_date!)}`,
      p(`Hi ${esc(b.first_name)}, the balance of ${money(owed, b.currency)} for ${esc(b.retreat.title)} (${dateRange(b.date.start_date, b.date.end_date)}) is ${overdue ? "overdue" : `due on ${longDate(b.balance_due_date!)}`}.`) +
      button(statusUrl(b), `Pay ${money(owed, b.currency)}`));
    await db.from("bookings").update({ balance_reminded_at: new Date().toISOString() }).eq("id", b.id);
    reminders++;
  }

  const { data: stale } = await db.from("bookings").select("id").eq("status", "requested").lt("created_at", new Date(Date.now() - 6 * 86400000).toISOString());
  for (const row of stale ?? []) {
    const b = (await loadBooking({ id: row.id }))!;
    await declineRequest(b, "expired").catch((e) => console.error(e));
    expired++;
  }
  await db.from("bookings").update({ status: "expired" }).eq("status", "pending_payment").lt("created_at", new Date(Date.now() - 86400000).toISOString());
  return { reminders, expired };
}

// ---------------------------------------------------------------------------
// Emails
// ---------------------------------------------------------------------------
export async function hostEmailFor(host: Host): Promise<string> {
  const { data } = await admin().from("profiles").select("email").eq("id", host.user_id).single();
  return data?.email ?? "";
}

function bookingRows(b: FullBooking, paidNow: number): [string, string][] {
  const list: [string, string][] = [
    ["Booking reference", b.ref],
    ["Dates", dateRange(b.date.start_date, b.date.end_date)],
    ["Room", b.room.name],
    ["Guests", String(b.guests)],
    ["Total", money(b.total, b.currency)],
    ["Paid", money(paidNow, b.currency)],
  ];
  if (b.total > paidNow && b.balance_due_date) list.push([`Balance due ${longDate(b.balance_due_date)}`, money(b.total - paidNow, b.currency)]);
  list.push(["Cancellation", refundLine(b.cancellation_policy, b.free_cancel_days, b.date.start_date, b.created_at.slice(0, 10))]);
  return list;
}

async function emailConfirmed(b: FullBooking): Promise<void> {
  await sendEmail(b.email, `You’re booked: ${b.retreat.title}`,
    p(`Hi ${esc(b.first_name)}, your place is confirmed. ${esc(b.host.name)} will be in touch before you arrive.`) +
    rows(bookingRows(b, b.amount_paid)) +
    p("Your payment is held safely by FindYogaRetreats and only passed to the host after your retreat starts.") +
    button(statusUrl(b), "View your booking"));
  await sendEmail(await hostEmailFor(b.host), `New booking: ${b.first_name} ${b.last_name}, ${dateRange(b.date.start_date, b.date.end_date)}`,
    p(`${esc(b.first_name)} ${esc(b.last_name)} booked ${esc(b.retreat.title)}.`) +
    rows([["Reference", b.ref], ["Dates", dateRange(b.date.start_date, b.date.end_date)], ["Room", b.room.name], ["Guests", String(b.guests)], ["Total", money(b.total, b.currency)]]) +
    (b.note ? p(`Their note: “${esc(b.note)}”`) : "") +
    button(`${env.siteUrl}/host/bookings`, "Open your bookings"));
}

async function emailRequest(b: FullBooking, amount: number): Promise<void> {
  await sendEmail(b.email, `Request sent: ${b.retreat.title}`,
    p(`Hi ${esc(b.first_name)}, we’ve sent your request to ${esc(b.host.name)}. They have up to 6 days to reply, usually much less.`) +
    p(`We’ve put a hold of ${money(amount, b.currency)} on your card. You’re only charged if the host accepts.`) +
    button(statusUrl(b), "View your request"));
  await sendEmail(await hostEmailFor(b.host), `Booking request: ${b.first_name} ${b.last_name}, ${dateRange(b.date.start_date, b.date.end_date)}`,
    p(`${esc(b.first_name)} ${esc(b.last_name)} would like to book ${esc(b.retreat.title)} (${esc(b.room.name)}, ${b.guests} guest(s)).`) +
    (b.note ? p(`Their note: “${esc(b.note)}”`) : "") +
    p("Please accept or decline within 6 days, or the request expires and the guest’s card hold is released.") +
    button(`${env.siteUrl}/host/bookings`, "Answer the request"));
}
