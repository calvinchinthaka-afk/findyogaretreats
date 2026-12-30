import "server-only";
import type Stripe from "stripe";
import { admin } from "./supabase/server";
import { today } from "./format";
import { notify } from "./emails";
import { p } from "./email";
import type { Host, Verification, VerificationType } from "./types";

/** Every check a host passes before their retreats can go live. */
export const CHECKS: { type: VerificationType; title: string; how: string; byStripe?: boolean; upload?: boolean; yearly?: boolean }[] = [
  { type: "id", title: "Identity", how: "Checked by Stripe when you set up payouts.", byStripe: true },
  { type: "bank", title: "Bank account", how: "Checked by Stripe when you set up payouts.", byStripe: true },
  { type: "certificate", title: "Teaching certificate", how: "Upload your certificate or take a photo of it. We look you up on the register you’re on.", upload: true },
  { type: "insurance", title: "Public liability insurance", how: "Upload your current certificate or take a photo of it, and tell us its dates. We recheck it every year.", upload: true, yearly: true },
  { type: "venue_call", title: "Venue video call", how: "A 15-minute video call where you show us around the venue.", },
];

export function latestByType(list: Verification[]): Partial<Record<VerificationType, Verification>> {
  const out: Partial<Record<VerificationType, Verification>> = {};
  for (const v of [...list].sort((a, b) => a.created_at.localeCompare(b.created_at))) out[v.type] = v;
  return out;
}

/** The row that counts today: a renewal waiting for our team doesn't cancel a document that is still in date. */
export function currentChecks(list: Verification[]): Partial<Record<VerificationType, Verification>> {
  const out = latestByType(list);
  for (const c of CHECKS) if (c.upload && !valid(out[c.type])) out[c.type] = latestByType(list.filter((v) => v.type === c.type && valid(v)))[c.type] ?? out[c.type];
  return out;
}

const valid = (v?: Verification) => !!v && v.status === "passed" && (!v.expires_at || v.expires_at >= today());

/** Recomputes the host's verification status from their checks. Suspended/rejected hosts stay as they are. */
export async function recomputeHostStatus(hostId: string): Promise<Host["verification_status"]> {
  const db = admin();
  const { data: host } = await db.from("hosts").select("verification_status").eq("id", hostId).single();
  if (!host || host.verification_status === "suspended" || host.verification_status === "rejected") return host?.verification_status ?? "unverified";
  const { data } = await db.from("verifications").select("*").eq("host_id", hostId);
  const latest = currentChecks((data ?? []) as Verification[]);
  const status = CHECKS.every((c) => valid(latest[c.type])) ? "verified" : CHECKS.some((c) => latest[c.type]) ? "pending" : "unverified";
  const insurance = latest.insurance?.status === "passed" ? latest.insurance.expires_at : null;
  await db.from("hosts").update({ verification_status: status, insurance_expiry_date: insurance }).eq("id", hostId);
  return status;
}

/** Hourly job: a host whose insurance has run out stops being verified that day, and is told why. */
export async function expireInsurance(): Promise<number> {
  const { data } = await admin().from("hosts").select("id, profile:profiles!hosts_user_id_fkey(email)").eq("verification_status", "verified").eq("is_sample", false).lt("insurance_expiry_date", today());
  let n = 0;
  for (const h of data ?? []) if ((await recomputeHostStatus(h.id)) !== "verified") {
    n++;
    await notify.host((h.profile as unknown as { email: string } | null)?.email ?? "", "Your insurance has expired", p("The insurance certificate we have for you has passed its expiry date, so your listings are hidden for now. Upload your new certificate and we’ll check it."), "/host/verification", "Upload your certificate");
  }
  return n;
}

/** Stripe told us about a host's account: record identity and bank checks. */
export async function syncStripeAccount(a: Stripe.Account) {
  const db = admin();
  const { data: host } = await db.from("hosts").select("id").eq("stripe_account_id", a.id).maybeSingle();
  if (!host) return;
  const ready = Boolean(a.details_submitted && a.payouts_enabled && a.capabilities?.transfers === "active");
  await db.from("hosts").update({ payouts_enabled: ready }).eq("id", host.id);
  const { data: existing } = await db.from("verifications").select("*").eq("host_id", host.id).in("type", ["id", "bank"]);
  const latest = latestByType((existing ?? []) as Verification[]);
  const identityOk = a.details_submitted && !(a.requirements?.currently_due ?? []).some((r) => r.includes("verification"));
  const bankOk = (a.external_accounts?.data?.length ?? 0) > 0 && a.payouts_enabled;
  for (const [type, ok] of [["id", identityOk], ["bank", bankOk]] as const) {
    const status = ok ? "passed" : "pending";
    if (latest[type]?.status === status) continue;
    await db.from("verifications").insert({ host_id: host.id, type, status, note: "From Stripe", checked_at: ok ? new Date().toISOString() : null });
  }
  await recomputeHostStatus(host.id);
}
