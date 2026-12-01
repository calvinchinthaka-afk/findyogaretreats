// Cancellation tiers, 72-hour cooling-off and refund tables. Pure functions.
import { addDays, daysBetween, today } from "./format.ts";

export type Policy = "flexible" | "moderate" | "strict";

/** Full refund at `full`+ days before; half refund from `half` days; nothing after. */
export const TIERS: Record<Policy, { full: number; half?: number }> = {
  flexible: { full: 14 },
  moderate: { full: 30, half: 15 },
  strict: { full: 60 },
};

export const COOLING_OFF_HOURS = 72;
export const COOLING_OFF_MIN_DAYS = 14;

export function percentFor(policy: Policy, daysBefore: number): number {
  const t = TIERS[policy];
  if (daysBefore >= t.full) return 100;
  if (t.half !== undefined && daysBefore >= t.half) return 50;
  return 0;
}

/** 72-hour cooling-off, only for bookings made 14+ days before the start. Returns an ISO time or null. */
export function coolingOffUntil(bookedAt: Date, startDate: string): string | null {
  if (daysBetween(today(bookedAt), startDate) < COOLING_OFF_MIN_DAYS) return null;
  return new Date(bookedAt.getTime() + COOLING_OFF_HOURS * 3600_000).toISOString();
}

export function bookedWithin14Days(startDate: string, on = today()): boolean {
  return daysBetween(on, startDate) < COOLING_OFF_MIN_DAYS;
}

export function refundFor(o: {
  policy: Policy; startDate: string; paid: number; at?: Date; cancelledBy?: string; coolingOffUntil?: string | null;
}): { refund: number; percent: number; rule: string } {
  const at = o.at ?? new Date();
  if (o.cancelledBy && o.cancelledBy !== "guest") return { refund: o.paid, percent: 100, rule: "Cancelled by the host or our team: full refund." };
  if (o.coolingOffUntil && at.getTime() <= new Date(o.coolingOffUntil).getTime())
    return { refund: o.paid, percent: 100, rule: "Within the 72-hour cooling-off period: full refund." };
  const days = daysBetween(today(at), o.startDate);
  const percent = percentFor(o.policy, days);
  const refund = Math.floor((o.paid * percent) / 100);
  const t = TIERS[o.policy];
  const rule = percent === 100 ? `Cancelled ${t.full}+ days before: full refund.`
    : percent === 50 ? `Cancelled ${t.half}–${t.full - 1} days before: 50% back.`
    : `Cancelled less than ${t.half ?? t.full} days before: no refund.`;
  return { refund, percent, rule };
}

export interface RefundRow { from: string | null; to: string | null; percent: number; amounts: number[] }

/**
 * Refunds in pounds by date, for the listing and checkout. Each row is a date range and what
 * you'd get back, based on what you'd have paid by then (deposit, then the balance).
 */
export function refundTable(o: { policy: Policy; startDate: string; deposit: number; total: number; balanceDueDate: string | null; bookedOn?: string }): RefundRow[] {
  const t = TIERS[o.policy];
  const bands: { lastDay: string | null; firstDay: string | null; percent: number }[] = [];
  const fullUntil = addDays(o.startDate, -t.full);
  bands.push({ firstDay: null, lastDay: fullUntil, percent: 100 });
  if (t.half !== undefined) bands.push({ firstDay: addDays(fullUntil, 1), lastDay: addDays(o.startDate, -t.half), percent: 50 });
  bands.push({ firstDay: addDays(o.startDate, -(t.half ?? t.full) + 1), lastDay: null, percent: 0 });
  const on = o.bookedOn ?? today();
  const paidOn = (d: string) => (o.balanceDueDate && d >= o.balanceDueDate ? o.total : o.deposit);
  return bands
    .filter((b) => !b.lastDay || b.lastDay >= on)
    .map((b) => {
      const first = b.firstDay && b.firstDay > on ? b.firstDay : on;
      const last = b.lastDay ?? o.startDate;
      const amounts = Array.from(new Set([paidOn(first), paidOn(last)])).map((p) => Math.floor((p * b.percent) / 100));
      return { from: b.firstDay && b.firstDay > on ? b.firstDay : null, to: b.lastDay, percent: b.percent, amounts };
    });
}

export function policySummary(policy: Policy): string {
  const t = TIERS[policy];
  if (policy === "moderate") return `Full refund ${t.full}+ days before, 50% ${t.half}–${t.full - 1} days before`;
  return `Full refund ${t.full}+ days before, no refund after`;
}

/** Short line for cards and summaries, correct even when the full-refund date has passed. */
export function refundLine(policy: Policy, startDate: string, on = today()): string {
  const until = addDays(startDate, -TIERS[policy].full);
  if (until >= on) return `Full refund if you cancel by ${new Date(until + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`;
  const pct = percentFor(policy, daysBetween(on, startDate));
  return pct ? `${pct}% refund if you cancel now` : "Non-refundable: the full-refund date has passed";
}
