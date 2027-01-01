import { test } from "node:test";
import assert from "node:assert/strict";
import { choices, feeds, teaches } from "./find.ts";

const r = (styles: string[], diets?: string[]) => ({ styles, details: diets ? { diets } : null });

test("a yoga style is found however it is typed", () => {
  assert.equal(teaches(r(["Hatha", "Yin Yang"]), "hatha"), true);
  assert.equal(teaches(r(["Yin Yang"]), "Yin"), false, "Yin Yang is its own style");
  assert.equal(teaches(r([]), "Yin"), false);
});
test("food only matches what the host says they can cook", () => {
  assert.equal(feeds(r([], ["Vegetarian", "Gluten-free"]), "Gluten-free"), true);
  assert.equal(feeds(r([], ["Vegetarian"]), "Vegan"), false);
  assert.equal(feeds(r([]), "Vegan"), false, "nothing said means we don't promise it");
  assert.equal(feeds(r([], ["Vegan"]), "Vegetarian"), true, "vegan food is vegetarian too");
});
test("the lists only offer what a guest could really find, most common first, and keep what they chose", () => {
  assert.deepEqual(choices([["Yin", "Hatha"], ["Hatha"], ["hatha"]], undefined), ["Hatha", "Yin"]);
  assert.deepEqual(choices([["Hatha"]], "Kundalini"), ["Hatha", "Kundalini"]);
  assert.deepEqual(choices([["Hatha"]], "<script>".repeat(20)), ["Hatha"], "nothing odd from the address");
});
