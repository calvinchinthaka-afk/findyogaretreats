import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanSearch, describeSearch, filtersOf, freshMatches, searchHref } from "./saved-search.ts";

test("only real search boxes are kept, in a fixed order, so the same search is the same search", () => {
  const a = cleanSearch({ food: "Vegan", q: " Bali ", junk: "x", sort: "price", page: "2", max: "1500" });
  assert.deepEqual(a, { q: "Bali", max: "1500", food: "Vegan" });
  assert.equal(JSON.stringify(a), JSON.stringify(cleanSearch({ max: "1500", q: "Bali", food: "Vegan" })));
  assert.equal(cleanSearch({ sort: "price", q: "  " }), null, "an empty search would match everything");
});
test("long or odd answers are dropped", () => {
  assert.equal(cleanSearch({ q: "x".repeat(200) })!.q.length, 80);
  assert.equal(cleanSearch({ max: "lots" }), null);
  assert.equal(cleanSearch({ month: "2027-13" }), null);
  assert.deepEqual(cleanSearch({ month: "2027-06" }), { month: "2027-06" });
});
test("a search reads as plain words", () => {
  assert.equal(describeSearch({ q: "Bali", month: "2027-06", max: "1500", food: "Vegan" }, {}), "Bali, June 2027, up to £1,500, Vegan food");
  assert.equal(describeSearch({ type: "silent", level: "beginner", length: "week", style: "Yin" }, { type: { silent: "Silent" }, level: { beginner: "Beginners" }, length: { week: ["5 to 7 days", 5, 7] } }), "Silent, beginners, 5 to 7 days, Yin yoga");
});
test("it opens the same search again", () => {
  assert.equal(searchHref({ q: "Costa Rica", food: "Vegan" }), "/search?q=Costa+Rica&food=Vegan");
  assert.deepEqual(filtersOf({ q: "Bali", max: "1500", food: "Vegan" }), { q: "Bali", type: undefined, month: undefined, maxPrice: 1500, level: undefined, length: undefined, style: undefined, diet: "Vegan" });
});
test("each retreat is only ever sent once, and examples never are", () => {
  const list = [{ id: "a", is_sample: false }, { id: "b", is_sample: false }, { id: "c", is_sample: true }];
  assert.deepEqual(freshMatches(list, ["a"]).map((r) => r.id), ["b"]);
  assert.deepEqual(freshMatches(list, ["a", "b"]), []);
});
test("a month that has passed is finished with", async () => {
  const { isOver } = await import("./saved-search.ts");
  assert.equal(isOver({ month: "2026-12" }, "2027-01-01"), true);
  assert.equal(isOver({ month: "2027-01" }, "2027-01-31"), false);
  assert.equal(isOver({ q: "Bali" }, "2027-01-01"), false);
});
