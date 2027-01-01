// Commission, international card fees and payout release dates. Pure functions: no I/O.
// All amounts are integer pence.
import { addDays } from "./format.ts";

export type CardRegion = "uk" | "europe" | "international";

const UK = ["GB", "IM", "JE", "GG"];
// EEA + Switzerland: "European" cards.
const EUROPE = ["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IE","IT","LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE","IS","LI","NO","CH"];

export function cardRegion(country: string | null | undefined): CardRegion {
  const c = (country ?? "").toUpperCase();
  if (UK.includes(c)) return "uk";
  if (EUROPE.includes(c)) return "europe";
  return "international";
}

export interface Rates {
  commission: number;      // 0.12
  intlCardFee: number;     // 0.02 (allowed 0.02–0.03), added for European and international cards
  holdbackPct: number;     // 0.15 (allowed 0.10–0.20), held until the complaint window closes
  maxHoldDays: number;     // 85: Stripe can only delay payouts about 90 days
  complaintWindowDays: number; // 3: the first day when a full 48 hours have passed since the retreat ended
}

export const DEFAULT_RATES: Rates = { commission: 0.12, intlCardFee: 0.02, holdbackPct: 0.15, maxHoldDays: 85, complaintWindowDays: 3 };

export function clampRates(r: Partial<Rates>): Rates {
  const x = { ...DEFAULT_RATES, ...Object.fromEntries(Object.entries(r).filter(([, v]) => Number.isFinite(v))) } as Rates;
  x.intlCardFee = Math.min(0.03, Math.max(0.02, x.intlCardFee));
  x.holdbackPct = Math.min(0.2, Math.max(0.1, x.holdbackPct));
  x.maxHoldDays = Math.min(89, Math.max(1, Math.round(x.maxHoldDays)));
  return x;
}

/**
 * What one guest payment means for the host.
 * - Commission is on the booking value. When the rest is paid to the host on arrival, the
 *   whole booking's commission comes out of the deposit we hold.
 * - The international card top-up applies only to money charged on a non-UK card.
 * - After a cancellation, commission is only on what the guest didn't get back.
 */
export function splitPayment(o: {
  amount: number; refunded?: number; kind: "deposit" | "balance" | "full"; bookingTotal: number;
  balanceRule: "30_days_before" | "on_arrival"; bookingActive: boolean; commissionRate: number; intlCardFee: number; region: CardRegion;
  /** This payment's part of the deposit, when a voucher and a card paid it together. */
  share?: number;
}): { net: number; commission: number; cardFee: number; host: number } {
  const net = Math.max(0, o.amount - (o.refunded ?? 0));
  const base = o.balanceRule === "on_arrival" && o.kind === "deposit" && o.bookingActive ? Math.round(o.bookingTotal * (o.share ?? 1)) : net;
  const cardFee = o.region === "uk" ? 0 : Math.round(net * o.intlCardFee);
  const commission = Math.min(Math.round(base * o.commissionRate), net - cardFee);
  return { net, commission, cardFee, host: net - commission - cardFee };
}

/**
 * When the host's share is released from escrow: most when the retreat starts, the hold-back
 * once the 48-hour complaint window after the retreat closes. Nothing is held longer than
 * maxHoldDays after the payment (Stripe's limit), so bookings made far ahead release earlier.
 */
export function payoutSchedule(o: { host: number; start: string; end: string; paidOn: string; rates: Rates }) {
  const latest = addDays(o.paidOn, o.rates.maxHoldDays);
  const cap = (d: string) => (d > latest ? latest : d);
  const holdback = Math.round(o.host * o.rates.holdbackPct);
  const rows: { kind: "main" | "holdback"; amount: number; releaseDate: string }[] = [{ kind: "main", amount: o.host - holdback, releaseDate: cap(o.start) }];
  if (holdback > 0) rows.push({ kind: "holdback", amount: holdback, releaseDate: cap(addDays(o.end, o.rates.complaintWindowDays)) });
  return rows.filter((r) => r.amount > 0);
}

/** For "rest due on arrival", the deposit must cover commission plus the card top-up. */
export function minDepositPence(pricePp: number, rates: Rates): number {
  return Math.ceil(pricePp * (rates.commission + 0.03) / 100) * 100;
}

/** "You keep" calculator for the host pages. */
export function hostTakeHome(price: number, rates: Rates, region: CardRegion = "uk") {
  const commission = Math.round(price * rates.commission);
  const cardFee = region === "uk" ? 0 : Math.round(price * rates.intlCardFee);
  return { commission, cardFee, host: price - commission - cardFee };
}
