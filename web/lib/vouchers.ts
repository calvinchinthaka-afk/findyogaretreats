import "server-only";
import type Stripe from "stripe";
import { cookies } from "next/headers";
import { admin } from "./supabase/server";
import { env } from "./env";
import { esc, money } from "./format";
import { button, p, rows, sendEmail } from "./email";
import { stripe } from "./stripe";
import { cleanCode, newCode, showCode, VOUCHER_COOKIE, type Gift } from "./voucher.ts";

export interface Voucher {
  id: string; code: string; amount_pence: number; balance_pence: number; refunded_pence: number; status: "active" | "stopped" | "refunded";
  to_name: string; from_name: string; message: string; buyer_email: string; stripe_payment_intent: string | null; emailed_at: string | null; created_at: string;
}

/** A voucher that can be used, and how much is on it. Counts money this guest's own unfinished payments have set aside. */
export async function usableVoucher(typed: string | null | undefined, guestId: string): Promise<{ id: string; code: string; balance: number } | null> {
  const code = env.giftVouchers ? cleanCode(typed) : null;
  if (!code) return null;
  const db = admin(), { data: v } = await db.from("gift_vouchers").select("id, code, balance_pence, status").eq("code", code).maybeSingle<Voucher>();
  if (!v || v.status !== "active") return null;
  const { data: held } = await db.from("payments").select("amount_pence, booking:bookings!inner(guest_id)").eq("voucher_id", v.id).eq("status", "pending").eq("booking.guest_id", guestId);
  return { id: v.id, code: v.code, balance: v.balance_pence + (held ?? []).reduce((s, x) => s + x.amount_pence, 0) };
}

/** The voucher this guest has typed in, kept in a cookie so the code never appears in a web address. */
export const chosenVoucher = async (guestId: string) => (env.giftVouchers ? usableVoucher((await cookies()).get(VOUCHER_COOKIE)?.value, guestId) : null);

/** Saves a voucher once it's been paid for and emails it to the buyer. Safe to call twice. */
export async function issueVoucher(g: Gift, paid: { session: string; intent: string | null; charge: string | null }): Promise<void> {
  const db = admin();
  const { error } = await db.from("gift_vouchers").upsert({
    code: newCode(), amount_pence: g.amount, balance_pence: g.amount, to_name: g.to, from_name: g.from, message: g.message, buyer_email: g.email,
    stripe_session_id: paid.session, stripe_payment_intent: paid.intent, stripe_charge_id: paid.charge,
  }, { onConflict: "stripe_session_id", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  const { data: v } = await db.from("gift_vouchers").select("*").eq("stripe_session_id", paid.session).single<Voucher>();
  if (v && !v.emailed_at) await emailVoucher(v);
}

export async function emailVoucher(v: Voucher): Promise<void> {
  const sent = await sendEmail(v.buyer_email, `Your ${money(v.amount_pence)} gift voucher for ${v.to_name.replace(/[\r\n]/g, " ")}`,
    p("Thank you. Here is your gift voucher. Forward this email or print it.") +
    `<div style="border:1px solid #d9dcde;border-radius:12px;padding:20px;margin:0 0 16px">${v.message ? p(`“${esc(v.message)}”`) : ""}${rows([["For", esc(v.to_name)], ["From", esc(v.from_name)], ["Worth", money(v.amount_pence)], ["Code", `<b style="letter-spacing:1px">${showCode(v.code)}</b>`]])}</div>` +
    p("To use it, choose a retreat, then type the code where it says “Have a gift voucher?” before you pay. Anything left over stays on the voucher.") +
    p("Keep the code safe. Anyone who has it can spend it.") + button(`${env.siteUrl}/search`, "Find a retreat"));
  if (!sent) throw new Error("The voucher email didn’t send"); // Stripe tells us again, and we try again
  await admin().from("gift_vouchers").update({ emailed_at: new Date().toISOString() }).eq("id", v.id);
}

/** Stripe webhook: someone paid for a voucher. What it's worth is what Stripe took, whatever the form said. */
export async function onVoucherBought(session: Stripe.Checkout.Session): Promise<void> {
  const m = session.metadata ?? {};
  if (session.payment_status !== "paid" || !session.amount_total) return;
  const intent = await stripe().paymentIntents.retrieve(session.payment_intent as string);
  await issueVoucher({ amount: session.amount_total, to: m.to ?? "", from: m.from ?? "", message: m.message ?? "", email: m.email ?? session.customer_email ?? "" },
    { session: session.id, intent: intent.id, charge: typeof intent.latest_charge === "string" ? intent.latest_charge : intent.latest_charge?.id ?? null });
}

/** The buyer's bank wants the money back: stop the voucher, and hold every booking it paid towards. */
export async function onVoucherDisputed(intentId: string, why: string): Promise<boolean> {
  if (!env.giftVouchers) return false;
  const db = admin(), { data: v } = await db.from("gift_vouchers").update({ status: "stopped" }).eq("stripe_payment_intent", intentId).select("id").maybeSingle();
  if (!v) return false;
  const { data: used } = await db.from("payments").select("booking_id").eq("voucher_id", v.id).in("status", ["pending", "paid", "partially_refunded"]);
  if (used?.length) await db.from("bookings").update({ on_hold: true, hold_reason: `Gift voucher: ${why}` }).in("id", used.map((x) => x.booking_id));
  return true;
}
