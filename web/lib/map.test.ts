import { test } from "node:test";
import assert from "node:assert/strict";
import { REGIONS } from "./places.ts";
import { CENTRES, landPath, mapGroups, placeOn } from "./map.ts";

const R = (country: string, lat: number | null = null, lng: number | null = null) => ({ country, venue: lat === null ? null : { lat, lng } });
test("every country we list has a place on the map", () => {
  for (const c of new Set(Object.values(REGIONS).flat())) { assert.ok(CENTRES[c], c); const p = placeOn(...CENTRES[c]); assert.ok(p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100, c); }
});
test("places land where they should", () => {
  const uk = placeOn(...CENTRES["United Kingdom"]), bali = placeOn(...CENTRES["Indonesia"]), mexico = placeOn(...CENTRES["Mexico"]), za = placeOn(...CENTRES["South Africa"]);
  assert.ok(mexico.x < uk.x && uk.x < bali.x && uk.y < mexico.y && bali.y < za.y);
});
test("retreats are counted by country, and close countries share a pin", () => {
  const { pins, places } = mapGroups([R("Portugal"), R("Spain"), R("Spain"), R("Indonesia")], 14);
  assert.equal(pins.length, 2);
  const west = pins.find((p) => p.names.includes("Spain"))!;
  assert.deepEqual([[...west.names].sort(), west.count], [["Portugal", "Spain"], 3]);
  assert.deepEqual(places.map((p) => p.name).sort(), ["Indonesia", "Portugal", "Spain"]);
});
test("with room to spare each country has its own pin", () => assert.equal(mapGroups([R("Portugal"), R("Spain"), R("Greece")], 1).pins.length, 3));
test("countries that share a pin sit next to each other in the list, biggest pin first", () => {
  const { places } = mapGroups([R("Portugal"), R("Indonesia"), R("Spain"), R("Mexico"), R("Spain")], 14);
  assert.deepEqual(places.slice(0, 2).map((p) => p.name), ["Spain", "Portugal"]);
});
test("a venue's own position is used, to about a kilometre, and nonsense is ignored", () => {
  const near = mapGroups([R("India", 30.08694, 78.26761)], 14).pins[0], centre = mapGroups([R("India")], 14).pins[0];
  assert.ok(near.y < centre.y);
  for (const bad of [[999, 10], [10, -999], [NaN, 5], [0, 0]]) assert.deepEqual(mapGroups([R("India", bad[0], bad[1])], 14).pins[0].x, centre.x, String(bad));
});
test("a country we can't place is still listed", () => {
  const { pins, places } = mapGroups([R("Atlantis"), R("Spain")], 14);
  assert.equal(pins.length, 1);
  assert.ok(places.some((p) => p.name === "Atlantis" && p.count === 1));
});
test("the land is drawn", () => { const d = landPath(); assert.ok(d.length > 5000 && /^M[\d. ]+h0/.test(d) && !/NaN/.test(d)); });
