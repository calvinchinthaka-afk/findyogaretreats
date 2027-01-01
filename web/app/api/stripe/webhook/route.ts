import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { env } from "@/lib/env";
import { admin } from "@/lib/supabase/server";
import { onCheckoutCompleted, onCheckoutExpired } from "@/lib/bookings";
import { syncStripeAccount } from "@/lib/verification";
import { moderatorEmails } from "@/lib/auth";
import { sendEmail, p, button } from "@/lib/email";
import { onVoucherBought, onVoucherDisputed } from "@/lib/vouchers";

// Stripe → Developers → Webhooks → add endpoint https://findyogaretreats.com/api/stripe/webhook
// 1. "Your account": checkout.session.completed, checkout.session.expired, charge.dispute.created → STRIPE_WEBHOOK_SECRET
// 2. "Connected accounts", same address: account.updated → STRIPE_CONNECT_WEBHOOK_SECRET
export async function POST(req: Request) {
  const sig = req.headers.get("stripe-signature");
  const payload = await req.text();
  let event: Stripe.Event;
  try {
    // Stripe gives our own events and connected accounts' events separate endpoints, each with its own secret.
    try { event = stripe().webhooks.constructEvent(payload, sig ?? "", env.stripeWebhookSecret); }
    catch (e) { if (!env.stripeConnectWebhookSecret) throw e; event = stripe().webhooks.constructEvent(payload, sig ?? "", env.stripeConnectWebhookSecret); }
  } catch (e) {
    return new Response(`Bad signature: ${(e as Error).message}`, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        if (event.data.object.metadata?.gift) await onVoucherBought(event.data.object); else await onCheckoutCompleted(event.data.object);
        break;
      case "checkout.session.expired":
        await onCheckoutExpired(event.data.object);
        break;
      case "account.updated":
        await syncStripeAccount(event.data.object);
        break;
      case "charge.dispute.created": {
        const dispute = event.data.object;
        const pi = typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id;
        const db = admin();
        const { data: pay } = await db.from("payments").select("booking_id").eq("stripe_payment_intent", pi ?? "").maybeSingle();
        if (pi && (await onVoucherDisputed(pi, `card dispute ${dispute.id}, ${dispute.reason}`))) {
          await sendEmail(await moderatorEmails("bookings"), "A gift voucher payment was disputed", p(`Dispute ${dispute.id} (${dispute.reason}). The voucher is stopped, and any booking it paid towards is on hold.`) + button(`${env.siteUrl}/moderate/bookings`, "Open bookings"));
        } else if (pay) {
          await db.from("bookings").update({ on_hold: true, hold_reason: `Card dispute ${dispute.id}: ${dispute.reason}` }).eq("id", pay.booking_id);
          await sendEmail(await moderatorEmails("bookings"), "A guest disputed a payment", p(`Dispute ${dispute.id} (${dispute.reason}). The booking is on hold, so the host won’t be paid until you release it.`) + button(`${env.siteUrl}/moderate/bookings`, "Open bookings"));
        }
        break;
      }
    }
  } catch (e) {
    console.error("[stripe webhook]", event.type, e);
    return new Response("Handler failed", { status: 500 }); // Stripe retries
  }
  return Response.json({ received: true });
}
