import { test } from "node:test";
import assert from "node:assert/strict";
import { earningsByMonth, places } from "./host-figures.ts";

const P = (o: object) => ({ amount_pence: 10000, reversed_pence: 0, status: "scheduled", release_date: "2027-02-10", released_at: null, ...o });
test("money is put in the month it was paid, or is due to be paid", () => {
  const m = earningsByMonth([P({ status: "released", release_date: "2026-12-30", released_at: "2027-01-02T09:00:00Z" }), P({}), P({ amount_pence: 5000 })], "2027-01-01", 1, 2);
  assert.deepEqual(m.map((x) => [x.month, x.paid, x.coming]), [["2026-12", 0, 0], ["2027-01", 10000, 0], ["2027-02", 0, 15000], ["2027-03", 0, 0]]);
});
test("money taken back for a refund is not counted", () => {
  const m = earningsByMonth([P({ status: "released", released_at: "2027-01-02T09:00:00Z", reversed_pence: 4000 }), P({ status: "cancelled" })], "2027-01-01", 0, 1);
  assert.equal(m[0].paid, 6000); assert.equal(m[1].coming, 0);
});
test("a payment that is late shows in this month, not in the past", () => {
  const m = earningsByMonth([P({ release_date: "2026-11-01" })], "2027-01-01", 2, 1);
  assert.equal(m.find((x) => x.month === "2027-01")!.coming, 10000);
});
test("years roll over", () => { assert.deepEqual(earningsByMonth([], "2027-11-15", 0, 2).map((x) => x.month), ["2027-11", "2027-12", "2028-01"]); });
test("places are added up across dates", () => {
  assert.deepEqual(places([{ capacity: 10, spots_left: 4 }, { capacity: 8, spots_left: 8 }]), { sold: 6, total: 18, left: 12, pct: 33 });
  assert.deepEqual(places([]), { sold: 0, total: 0, left: 0, pct: 0 });
});
test("empty months before and after are left out, but this month and the next two always show", async () => {
  const { trimMonths } = await import("./host-figures.ts");
  const m = (rows: object[]) => trimMonths(earningsByMonth(rows as never, "2027-01-01", 5, 6), "2027-01").map((x) => x.month);
  assert.deepEqual(m([P({})]), ["2027-01", "2027-02", "2027-03"]);
  assert.deepEqual(m([P({ status: "released", released_at: "2026-11-03T09:00:00Z" }), P({ release_date: "2027-05-01" })]), ["2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05"]);
});
