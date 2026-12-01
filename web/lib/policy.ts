import type { Policy } from "./types";
import { addDays, daysBetween, today } from "./format";

/**
 * Refund rules (must match /cancellation-policies):
 *  free      – everything back up to `freeDays` before the start. After that the deposit is kept;
 *              anything paid on top of the deposit comes back if 14+ days before.
 *  flexible  – 30+ days: everything back · 15–29 days: half back · 0–14 days: nothing.
 *  moderate  – 60+ days: everything back · 30–59 days: half back · 0–29 days: nothing.
 * If the host or a moderator cancels, the guest always gets everything back.
 */
export function refundFor(opts: {
  policy: Policy; freeDays: number; startDate: string; deposit: number; paid: number; on?: string; cancelledBy?: string;
}): { refund: number; percent: number; rule: string } {
  const { policy, freeDays, startDate, deposit, paid } = opts;
  if (opts.cancelledBy && opts.cancelledBy !== "guest") return { refund: paid, percent: 100, rule: "Cancelled by the host or our team: full refund." };
  const days = daysBetween(opts.on ?? today(), startDate);
  if (policy === "free") {
    if (days >= freeDays) return { refund: paid, percent: 100, rule: `Cancelled ${freeDays}+ days before: full refund.` };
    const extra = Math.max(0, paid - deposit);
    const refund = days >= 14 ? extra : 0;
    return { refund, percent: paid ? Math.round((refund / paid) * 100) : 0, rule: "After the free cancellation date the deposit isn’t refundable." };
  }
  const [full, half] = policy === "flexible" ? [30, 15] : [60, 30];
  if (days >= full) return { refund: paid, percent: 100, rule: `Cancelled ${full}+ days before: full refund.` };
  if (days >= half) return { refund: Math.floor(paid / 2), percent: 50, rule: `Cancelled ${half}–${full - 1} days before: half back.` };
  return { refund: 0, percent: 0, rule: `Cancelled less than ${half} days before: no refund.` };
}

/** Last day the guest can cancel for a full refund. */
export function fullRefundUntil(policy: Policy, freeDays: number, startDate: string): string {
  const days = policy === "free" ? freeDays : policy === "flexible" ? 30 : 60;
  return addDays(startDate, -days);
}

export function policySummary(policy: Policy, freeDays: number): string {
  if (policy === "free") return `Full refund up to ${freeDays} days before`;
  if (policy === "flexible") return "Full refund 30+ days before, 50% 15–29 days before";
  return "Full refund 60+ days before, 50% 30–59 days before";
}

/** Plain-English refund line for a start date, correct even when the full-refund date has passed. */
export function refundLine(policy: Policy, freeDays: number, startDate: string, now = today()): string {
  const until = fullRefundUntil(policy, freeDays, startDate);
  if (until >= now) return `Full refund if you cancel by ${new Date(until + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`;
  const { percent } = refundFor({ policy, freeDays, startDate, deposit: 100, paid: 100, on: now });
  return percent ? `${percent}% refund if you cancel now` : "Non-refundable: the full-refund date has passed";
}
