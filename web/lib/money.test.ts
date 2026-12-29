// Run with: npm test   (Node's built-in test runner, no extra packages)
import { test } from "node:test";
import assert from "node:assert/strict";
import { cardRegion, splitPayment, payoutSchedule, clampRates, DEFAULT_RATES, minDepositPence, hostTakeHome } from "./money.ts";
import { refundFor, refundTable, coolingOffUntil, bookedWithin14Days, percentFor, refundLine } from "./policy.ts";
import { quote } from "./pricing.ts";

const at = (iso: string) => new Date(iso);

// ---------------------------------------------------------------------------
// Refunds
// ---------------------------------------------------------------------------
test("flexible: full refund 14+ days before, nothing after", () => {
  assert.equal(percentFor("flexible", 14), 100);
  assert.equal(percentFor("flexible", 13), 0);
  assert.equal(refundFor({ policy: "flexible", startDate: "2027-03-15", paid: 18000, at: at("2027-03-01T10:00:00Z") }).refund, 18000);
  assert.equal(refundFor({ policy: "flexible", startDate: "2027-03-15", paid: 18000, at: at("2027-03-02T10:00:00Z") }).refund, 0);
});

test("moderate: full 30+, 50% at 15–29, nothing 0–14", () => {
  assert.deepEqual([30, 29, 15, 14, 0].map((d) => percentFor("moderate", d)), [100, 50, 50, 0, 0]);
  assert.equal(refundFor({ policy: "moderate", startDate: "2027-03-31", paid: 89000, at: at("2027-03-10T09:00:00Z") }).refund, 44500);
});

test("strict: full 60+, nothing after", () => {
  assert.deepEqual([60, 59, 1].map((d) => percentFor("strict", d)), [100, 0, 0]);
});

test("host or moderator cancelling always refunds everything", () => {
  for (const by of ["host", "moderator"]) {
    assert.equal(refundFor({ policy: "strict", startDate: "2027-01-02", paid: 50000, at: at("2027-01-01T09:00:00Z"), cancelledBy: by }).refund, 50000);
  }
});

test("refund table shows pounds by date and switches to the full amount after the balance date", () => {
  const rows = refundTable({ policy: "moderate", startDate: "2027-06-30", deposit: 18000, total: 89000, balanceDueDate: "2027-05-31", bookedOn: "2027-01-10" });
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { from: null, to: "2027-05-31", percent: 100, amounts: [18000, 89000] });
  assert.deepEqual(rows[1], { from: "2027-06-01", to: "2027-06-15", percent: 50, amounts: [44500] });
  assert.deepEqual(rows[2], { from: "2027-06-16", to: null, percent: 0, amounts: [0] });
});

test("refund table drops bands that are already over", () => {
  const rows = refundTable({ policy: "moderate", startDate: "2027-01-20", deposit: 10000, total: 10000, balanceDueDate: null, bookedOn: "2027-01-01" });
  assert.deepEqual(rows.map((r) => r.percent), [50, 0]);
});

test("refund line never shows a full-refund date in the past", () => {
  assert.match(refundLine("flexible", "2027-03-15", "2027-01-01"), /by 1 March 2027/);
  assert.equal(refundLine("flexible", "2027-03-15", "2027-03-10"), "Non-refundable: the full-refund date has passed");
  assert.equal(refundLine("moderate", "2027-03-31", "2027-03-10"), "50% refund if you cancel now");
});

// ---------------------------------------------------------------------------
// Cooling-off
// ---------------------------------------------------------------------------
test("72-hour cooling-off only when booked 14+ days before the start", () => {
  assert.equal(coolingOffUntil(at("2027-01-01T12:00:00Z"), "2027-01-15"), "2027-01-04T12:00:00.000Z");
  assert.equal(coolingOffUntil(at("2027-01-02T12:00:00Z"), "2027-01-15"), null);
  assert.equal(bookedWithin14Days("2027-01-15", "2027-01-02"), true);
  assert.equal(bookedWithin14Days("2027-01-15", "2027-01-01"), false);
});

test("cooling-off overrides a strict policy, then expires", () => {
  const until = coolingOffUntil(at("2027-01-01T12:00:00Z"), "2027-02-01");
  const base = { policy: "strict" as const, startDate: "2027-02-01", paid: 30000, coolingOffUntil: until };
  assert.equal(refundFor({ ...base, at: at("2027-01-04T11:59:00Z") }).refund, 30000);
  assert.equal(refundFor({ ...base, at: at("2027-01-04T12:01:00Z") }).refund, 0);
});

// ---------------------------------------------------------------------------
// Balance dates and pay-in-full
// ---------------------------------------------------------------------------
test("deposit now, balance 30 days before", () => {
  const q = quote({ pricePp: 89000, depositPp: 18000, guests: 2, startDate: "2027-06-30", balanceRule: "30_days_before", bookedOn: "2027-01-10" });
  assert.deepEqual(q, { stay: 178000, nights: 0, extras: 0, total: 178000, payNow: 36000, balance: 142000, balanceDueDate: "2027-05-31", balanceOnArrival: false, payInFull: false });
});

test("booking within 30 days takes full payment up front", () => {
  const q = quote({ pricePp: 89000, depositPp: 18000, guests: 1, startDate: "2027-02-05", balanceRule: "30_days_before", bookedOn: "2027-01-10" });
  assert.equal(q.payNow, 89000);
  assert.equal(q.balanceDueDate, null);
});

test("rest due on arrival keeps the deposit only", () => {
  const q = quote({ pricePp: 89000, depositPp: 18000, supplementPp: 10000, guests: 1, startDate: "2027-02-05", balanceRule: "on_arrival", bookedOn: "2027-01-10" });
  assert.deepEqual([q.total, q.payNow, q.balance, q.balanceOnArrival], [99000, 18000, 81000, true]);
});

// ---------------------------------------------------------------------------
// Commission and card fees
// ---------------------------------------------------------------------------
test("card regions", () => {
  assert.deepEqual(["GB", "JE", "FR", "CH", "NO", "US", "AU", null].map(cardRegion), ["uk", "uk", "europe", "europe", "europe", "international", "international", "international"]);
});

test("12% for UK cards, plus 2% for international cards", () => {
  const base = { amount: 100000, kind: "full" as const, bookingTotal: 100000, balanceRule: "30_days_before" as const, bookingActive: true, commissionRate: 0.12, intlCardFee: 0.02 };
  assert.deepEqual(splitPayment({ ...base, region: "uk" }), { net: 100000, commission: 12000, cardFee: 0, host: 88000 });
  assert.deepEqual(splitPayment({ ...base, region: "europe" }), { net: 100000, commission: 12000, cardFee: 2000, host: 86000 });
  assert.deepEqual(splitPayment({ ...base, region: "international" }), { net: 100000, commission: 12000, cardFee: 2000, host: 86000 });
});

test("rest on arrival: the whole booking's commission comes from the deposit", () => {
  const r = splitPayment({ amount: 18000, kind: "deposit", bookingTotal: 89000, balanceRule: "on_arrival", bookingActive: true, commissionRate: 0.12, intlCardFee: 0.02, region: "uk" });
  assert.deepEqual(r, { net: 18000, commission: 10680, cardFee: 0, host: 7320 });
});

test("after a cancellation, commission is only on what the guest didn't get back", () => {
  const r = splitPayment({ amount: 18000, refunded: 9000, kind: "deposit", bookingTotal: 89000, balanceRule: "on_arrival", bookingActive: false, commissionRate: 0.12, intlCardFee: 0.02, region: "uk" });
  assert.deepEqual(r, { net: 9000, commission: 1080, cardFee: 0, host: 7920 });
  const all = splitPayment({ amount: 18000, refunded: 18000, kind: "deposit", bookingTotal: 89000, balanceRule: "30_days_before", bookingActive: false, commissionRate: 0.12, intlCardFee: 0.02, region: "international" });
  assert.deepEqual(all, { net: 0, commission: 0, cardFee: 0, host: 0 });
});

test("lower commission rates (referral, founding host) are respected", () => {
  const r = splitPayment({ amount: 50000, kind: "full", bookingTotal: 50000, balanceRule: "30_days_before", bookingActive: true, commissionRate: 0.06, intlCardFee: 0.02, region: "uk" });
  assert.equal(r.commission, 3000);
});

test("host never goes negative even with a tiny deposit", () => {
  const r = splitPayment({ amount: 1000, kind: "deposit", bookingTotal: 200000, balanceRule: "on_arrival", bookingActive: true, commissionRate: 0.12, intlCardFee: 0.03, region: "europe" });
  assert.equal(r.host, 0);
  assert.equal(r.commission + r.cardFee, 1000);
});

test("rates are clamped to the allowed ranges", () => {
  const r = clampRates({ intlCardFee: 0.05, holdbackPct: 0.5, maxHoldDays: 200 });
  assert.deepEqual([r.intlCardFee, r.holdbackPct, r.maxHoldDays], [0.03, 0.2, 89]);
});

test("deposit minimum for rest-on-arrival covers commission and card fee", () => {
  assert.equal(minDepositPence(89000, DEFAULT_RATES), 13400);
  assert.deepEqual(hostTakeHome(150000, DEFAULT_RATES, "international"), { commission: 18000, cardFee: 3000, host: 129000 });
});

// ---------------------------------------------------------------------------
// Payout release dates
// ---------------------------------------------------------------------------
test("most is released when the retreat starts, the hold-back 48 hours after it ends", () => {
  const rows = payoutSchedule({ host: 88000, start: "2027-03-08", end: "2027-03-14", paidOn: "2027-01-20", rates: DEFAULT_RATES });
  assert.deepEqual(rows, [
    { kind: "main", amount: 74800, releaseDate: "2027-03-08" },
    { kind: "holdback", amount: 13200, releaseDate: "2027-03-17" },
  ]);
});

test("nothing is held longer than Stripe allows: bookings made far ahead release earlier", () => {
  const rows = payoutSchedule({ host: 88000, start: "2027-09-01", end: "2027-09-07", paidOn: "2027-01-01", rates: DEFAULT_RATES });
  assert.deepEqual(rows.map((r) => r.releaseDate), ["2027-03-27", "2027-03-27"]);
});

test("refund table: a strict booking inside 60 days has one row with no dates and no refund", () => {
  const rows = refundTable({ policy: "strict", startDate: "2027-01-20", deposit: 30000, total: 114000, balanceDueDate: null, bookedOn: "2027-01-01" });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].percent, 0); assert.equal(rows[0].from, null); assert.equal(rows[0].to, null);
});
