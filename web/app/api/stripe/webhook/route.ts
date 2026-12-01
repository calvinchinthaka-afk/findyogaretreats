import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { env } from "@/lib/env";
import { admin } from "@/lib/supabase/server";
import { onCheckoutCompleted, onCheckoutExpired } from "@/lib/bookings";
import { moderatorEmails } from "@/lib/auth";
import { sendEmail, p, button } from "@/lib/email";

// Stripe → Developers → Webhooks → add endpoint https://findyogaretreats.com/api/stripe/webhook
// Events: checkout.session.completed, checkout.session.expired, account.updated, charge.dispute.created
// Tick "Listen to events on Connected accounts" as well for account.updated.
export async function POST(req: Request) {
  const sig = req.headers.get("stripe-signature");
  const payload = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(payload, sig ?? "", env.stripeWebhookSecret);
  } catch (e) {
    return new Response(`Bad signature: ${(e as Error).message}`, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        await onCheckoutCompleted(event.data.object);
        break;
      case "checkout.session.expired":
        await onCheckoutExpired(event.data.object);
        break;
      case "account.updated": {
        const a = event.data.object;
        const ready = Boolean(a.details_submitted && a.payouts_enabled && a.capabilities?.transfers === "active");
        await admin().from("hosts").update({ payouts_enabled: ready }).eq("stripe_account_id", a.id);
        break;
      }
      case "charge.dispute.created": {
        const dispute = event.data.object;
        const pi = typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id;
        const db = admin();
        const { data: pay } = await db.from("payments").select("booking_id").eq("stripe_payment_intent", pi ?? "").maybeSingle();
        if (pay) {
          await db.from("bookings").update({ on_hold: true, hold_reason: `Card dispute ${dispute.id}: ${dispute.reason}` }).eq("id", pay.booking_id);
          await sendEmail(await moderatorEmails(), "A guest disputed a payment", p(`Dispute ${dispute.id} (${dispute.reason}). The booking is on hold, so the host won’t be paid until you release it.`) + button(`${env.siteUrl}/moderate/bookings`, "Open bookings"));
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
