"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin, requireViewer } from "@/lib/auth";
import { simulatePayments } from "@/lib/bookings";
import { env, isConfigured } from "@/lib/env";
import { money } from "@/lib/format";
import { looksLikeBot } from "@/lib/limits.ts";
import { staffDid } from "@/lib/record";
import { safePath } from "@/lib/safe-next.ts";
import { stripe } from "@/lib/stripe";
import { admin } from "@/lib/supabase/server";
import { throttle } from "@/lib/throttle.ts";
import { readGift, VOUCHER_COOKIE } from "@/lib/voucher.ts";
import { emailVoucher, issueVoucher, usableVoucher, type Voucher } from "@/lib/vouchers";

const buys = throttle(10, 3600_000), tries = throttle(10, 15 * 60_000);

/** Buy a voucher. Nothing is saved until Stripe says it has been paid for. */
export async function buyVoucher(f: FormData) {
  if (!env.giftVouchers) redirect("/gift-cards");
  const g = readGift(f);
  if (!g) redirect("/gift-cards?error=details#giftForm");
  if (looksLikeBot(f) || !buys((await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local")) redirect("/gift-cards?error=busy#giftForm");
  if (simulatePayments()) {
    await issueVoucher(g, { session: `demo_${crypto.randomUUID()}`, intent: null, charge: null });
    redirect("/gift-cards?sent=1");
  }
  if (!isConfigured.stripe()) redirect("/gift-cards?error=busy#giftForm");
  const session = await stripe().checkout.sessions.create({
    mode: "payment", allowed_payment_method_types: ["card"], customer_email: g.email,
    line_items: [{ quantity: 1, price_data: { currency: "gbp", unit_amount: g.amount, product_data: { name: `FindYogaRetreats gift voucher, ${money(g.amount)}` } } }],
    payment_intent_data: { description: "Gift voucher", metadata: { gift: "1" } },
    metadata: { gift: "1", to: g.to, from: g.from, message: g.message, email: g.email },
    success_url: `${env.siteUrl}/gift-cards?sent=1`, cancel_url: `${env.siteUrl}/gift-cards?cancelled=1`,
  });
  redirect(session.url!);
}

/** "Have a gift voucher?" on the payment page. */
export async function applyVoucher(f: FormData) {
  const back = safePath(String(f.get("back") ?? ""), "/account"), v = await requireViewer(back), jar = await cookies();
  const to = (said: string) => { const u = new URL(back, env.siteUrl); for (const k of ["error", "voucher", "paid"]) u.searchParams.delete(k); u.searchParams.set("voucher", said); return `${u.pathname}${u.search}#voucher`; };
  if (f.get("remove")) { jar.delete(VOUCHER_COOKIE); redirect(to("off")); }
  if (!tries(v.id)) redirect(to("wait"));
  const found = await usableVoucher(String(f.get("code") ?? ""), v.id);
  if (!found) redirect(to("no"));
  if (!found.balance) redirect(to("empty"));
  jar.set(VOUCHER_COOKIE, found.code, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 2 * 3600 });
  redirect(to("on"));
}

const one = async (f: FormData) => (await admin().from("gift_vouchers").select("*").eq("id", String(f.get("id") ?? "")).maybeSingle<Voucher>()).data;

/** Admins: send the email again, to the address it was bought with. */
export async function resendVoucher(f: FormData) {
  const v = await requireAdmin(), x = await one(f);
  if (!x || x.status !== "active") redirect("/moderate/vouchers?error=gone");
  try { await emailVoucher(x); } catch { redirect("/moderate/vouchers?error=email"); }
  await staffDid(v, { entity: "voucher", id: x.id, action: "voucher_resend", label: `voucher for ${x.to_name}` });
  redirect("/moderate/vouchers?done=sent");
}

/** Admins: give the buyer back whatever hasn't been spent. */
export async function refundVoucher(f: FormData) {
  const v = await requireAdmin(), x = await one(f), db = admin();
  if (f.get("sure") !== "yes") redirect("/moderate/vouchers?error=sure");
  if (!x) redirect("/moderate/vouchers?error=gone");
  const { data, error } = await db.rpc("empty_voucher", { p_voucher: x.id }), pence = Number(data ?? 0);
  if (error || !pence) redirect("/moderate/vouchers?error=gone");
  try {
    if (x.stripe_payment_intent) await stripe().refunds.create({ payment_intent: x.stripe_payment_intent, amount: pence }, { idempotencyKey: `voucher-${x.id}-${x.refunded_pence + pence}` });
  } catch (e) {
    console.error("[voucher refund]", (e as Error).message);
    await db.from("gift_vouchers").update({ status: "active", balance_pence: pence, refunded_pence: x.refunded_pence }).eq("id", x.id).eq("status", "refunded").eq("balance_pence", 0);
    redirect("/moderate/vouchers?error=stripe");
  }
  await staffDid(v, { entity: "voucher", id: x.id, action: "voucher_refund", label: `${money(pence)} on the voucher for ${x.to_name}` });
  redirect("/moderate/vouchers?done=refunded");
}
