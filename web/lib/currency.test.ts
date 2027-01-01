import { test } from "node:test";
import assert from "node:assert/strict";
import { about, parseEcb, pickCurrency, perPound, CURRENCIES } from "./currency.ts";

const XML = `<Cube time='2026-12-31'><Cube currency='USD' rate='1.0585'/><Cube currency='GBP' rate='0.83300'/><Cube currency='INR' rate='99.0043'/></Cube>`;

test("the bank's list is read, with its date", () => {
  const r = parseEcb(XML)!;
  assert.equal(r.date, "2026-12-31");
  assert.equal(r.rates.USD, 1.0585);
  assert.equal(r.rates.EUR, 1);
});
test("a list that is broken, empty or has no pounds is not used", () => {
  for (const x of ["", "<html>Sorry</html>", "<Cube time='2026-12-31'><Cube currency='USD' rate='1.05'/></Cube>", "<Cube time='2026-12-31'><Cube currency='GBP' rate='0'/></Cube>"]) assert.equal(parseEcb(x), null, x);
});
test("one pound is worked out through the euro", () => {
  const r = parseEcb(XML)!;
  assert.ok(Math.abs(perPound(r, "EUR")! - 1 / 0.833) < 1e-9);
  assert.ok(Math.abs(perPound(r, "USD")! - 1.0585 / 0.833) < 1e-9);
  assert.equal(perPound(r, "CHF"), null, "not in the list, so we say nothing");
});
test("prices are shown as a rough whole amount, never as an exact charge", () => {
  assert.equal(about(89000, { code: "EUR", perPound: 1 / 0.833 }), "about €1,068");
  assert.equal(about(89000, { code: "USD", perPound: 1.0585 / 0.833 }), "about US$1,131");
  assert.equal(about(89000, { code: "INR", perPound: 99.0043 / 0.833 }), "about ₹105,779");
  assert.equal(about(89000, null), null);
  assert.equal(about(0, { code: "EUR", perPound: 1.2 }), null);
});
test("only a currency from our list is accepted from a cookie", () => {
  assert.equal(pickCurrency("EUR"), "EUR");
  for (const x of ["GBP", "eur", "XXX", "<b>", "__proto__", "constructor", undefined]) assert.equal(pickCurrency(x), null, String(x));
  assert.ok(Object.keys(CURRENCIES).length >= 8);
});
