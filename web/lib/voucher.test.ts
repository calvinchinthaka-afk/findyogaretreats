import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanCode, newCode, readGift, showCode, splitWithVoucher } from "./voucher.ts";
import { splitPayment } from "./money.ts";

test("codes are long, never repeat and survive being typed by hand", () => {
  const many = new Set(Array.from({ length: 2000 }, newCode));
  assert.equal(many.size, 2000);
  for (const c of many) { assert.match(c, /^[A-HJKMNP-Z2-9]{16}$/); assert.equal(cleanCode(showCode(c)), c); }
  const c = [...many][0];
  assert.match(showCode(c), /^(.{4}-){3}.{4}$/);
  assert.equal(cleanCode(` ${showCode(c).toLowerCase().replace(/-/g, " ")} `), c);
});
test("anything that isn't a code is refused", () => {
  for (const bad of ["", "ABC", undefined, null, "A".repeat(17), "ABCD-EFGH-IJKL-MNOP", "<script>alert(1)</script>"]) assert.equal(cleanCode(bad as string), null, String(bad));
});
test("the voucher pays first and the card pays the rest", () => {
  assert.deepEqual(splitWithVoucher(25000, 20000), { voucher: 20000, card: 0 });
  assert.deepEqual(splitWithVoucher(5000, 20000), { voucher: 5000, card: 15000 });
  assert.deepEqual(splitWithVoucher(0, 20000), { voucher: 0, card: 20000 });
});
test("the card is never asked for less than Stripe's 30p minimum", () => {
  assert.deepEqual(splitWithVoucher(19990, 20000), { voucher: 19970, card: 30 });
  assert.deepEqual(splitWithVoucher(10, 20), { voucher: 0, card: 20 });
});
const form = (o: object) => { const f = new FormData(); for (const [k, v] of Object.entries({ amount: "10000", to: "Mum", from: "Sam", email: "sam@example.com", message: "Enjoy", ...o })) f.set(k, v as string); return f; };
test("a gift form is read and tidied", () => {
  assert.deepEqual(readGift(form({ to: "  Mum ", message: "Enjoy\u0000 it" })), { amount: 10000, to: "Mum", from: "Sam", email: "sam@example.com", message: "Enjoy it" });
});
test("only our own amounts, a real email and short names are accepted", () => {
  for (const o of [{ amount: "1" }, { amount: "10000.5" }, { amount: "-5000" }, { email: "nope" }, { email: "a@b.com\nbcc:x@y.com" }, { to: "" }, { from: "" }, { to: "x".repeat(61) }, { message: "x".repeat(141) }]) assert.equal(readGift(form(o)), null, JSON.stringify(o));
});
test("a deposit paid partly by voucher and partly by card costs the host one commission, not two", () => {
  const all = { bookingTotal: 100000, balanceRule: "on_arrival" as const, kind: "deposit" as const, bookingActive: true, commissionRate: 0.08, intlCardFee: 0.02, region: "uk" as const };
  const one = splitPayment({ ...all, amount: 20000 });
  const a = splitPayment({ ...all, amount: 5000, share: 0.25 }), b = splitPayment({ ...all, amount: 15000, share: 0.75 });
  assert.equal(one.commission, 8000);
  assert.equal(a.commission + b.commission, 8000);
  assert.equal(a.host + b.host, one.host);
});
