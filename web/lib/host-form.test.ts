import test from "node:test";
import assert from "node:assert/strict";
import { contentFromForm, TYPES } from "./retreat-form.ts";
import { MEALS, ROOM_FEATURES, ROOM_IDEAS, ROOM_KINDS, BEDS, TYPE_LABEL } from "./retreat-details.ts";
import { langCode, LANGUAGES } from "./languages.ts";
import { checkLine } from "./registers.ts";
import { findCountries, findPlaces, timeZoneFor } from "./world-places.ts";

const label = (q: string, country = "") => { const p = findPlaces(q, country, 1)[0]; return p && [p.town, p.region, p.country].filter(Boolean).join(", "); };

test("towns are found worldwide, with or without accents and by their English name", () => {
  assert.equal(label("ubud"), "Ubud, Bali, Indonesia");
  assert.equal(label("malaga"), "Málaga, Andalusia, Spain");
  assert.equal(label("Seville"), "Sevilla, Andalusia, Spain");
  assert.equal(label("algarve"), "Algarve, Portugal");
  assert.equal(label("ubud, indonesia"), "Ubud, Bali, Indonesia");
  assert.equal(label("lagos", "Portugal"), "Lagos, Faro, Portugal");
  assert.equal(label("goa", "Portugal"), "Goa, India");
  assert.equal(label("erice", "Portugal"), "Erice, Sicily, Italy");
  assert.equal(findPlaces("ericei", "Portugal", 1)[0].town, "Ericeira");
  assert.deepEqual(findPlaces("u"), []);
});
test("countries and time zones", () => {
  assert.equal(findCountries("king")[0], "United Kingdom");
  assert.ok(findCountries("neth").includes("Netherlands"));
  assert.equal(timeZoneFor("Ubud, Bali", "Indonesia"), "Asia/Makassar");
  assert.equal(timeZoneFor(null, "Portugal"), "Europe/Lisbon");
  assert.equal(timeZoneFor("Anywhere", "Narnia"), null);
});
test("at least 25 retreat types, all kept when saved, and unknown ones dropped", () => {
  assert.ok(TYPES.length >= 25 && TYPES.length === Object.keys(TYPE_LABEL).length);
  const f = new FormData();
  for (const t of ["couples", "family", "made_up"]) f.append("types", t);
  assert.deepEqual(contentFromForm(f).types, ["couples", "family"]);
});
test("food photos remember their meals, and only for photos on the listing", () => {
  const f = new FormData(), u = "https://images.unsplash.com/a.jpg";
  f.append("food_photos", u); f.append("food_photos", "https://images.unsplash.com/b.jpg");
  f.set("food_photo_meals", JSON.stringify({ [u]: [MEALS[0], "Midnight feast"], "https://images.unsplash.com/gone.jpg": [MEALS[0]] }));
  assert.deepEqual(contentFromForm(f).details?.food_photo_meals, { [u]: [MEALS[0]] });
  f.set("food_photo_meals", "not json");
  assert.equal(contentFromForm(f).details?.food_photo_meals, undefined);
});
test("room ideas only use kinds, beds and features the form knows", () => {
  for (const r of ROOM_IDEAS) assert.ok(r.kind in ROOM_KINDS && r.bed in BEDS && (!r.feature || ROOM_FEATURES.includes(r.feature)), r.name);
});
test("languages become codes, and others stay as written", () => {
  assert.equal(langCode("portuguese"), "pt");
  assert.equal(langCode("Klingon"), "Klingon");
  assert.equal(new Set(Object.values(LANGUAGES)).size, Object.keys(LANGUAGES).length);
});
test("document facts read as one line", () => {
  assert.equal(checkLine({ register: "ya", number: "12345" }), "Yoga Alliance · Number 12345");
  assert.equal(checkLine({ kind: "Travel", insurer: "Acme", starts: "2026-12-01" }), "Travel insurance · Insurer: Acme · Starts 1 December 2026");
  assert.equal(checkLine({}), "");
});
