import { test } from "node:test";
import assert from "node:assert/strict";
import { scanText } from "./scan.ts";

const kinds = (t: string) => scanText(t).map((f) => f.kind);

test("finds plain and disguised contact details", () => {
  assert.ok(kinds("email me at sari@gmail.com").includes("email"));
  assert.ok(kinds("sari (at) gmail (dot) com").includes("email"));
  assert.ok(kinds("call +62 812 3456 7890").includes("phone"));
  assert.ok(kinds("zero seven nine one two three four five six").includes("phone"));
  assert.ok(kinds("find me on insta @sari.yoga").includes("social"));
  assert.ok(kinds("see www.sariyoga.com").includes("url"));
});

test("finds bypass and promo wording", () => {
  assert.ok(kinds("It's cheaper if you book direct").includes("bypass"));
  assert.ok(kinds("you can pay me directly").includes("bypass"));
  assert.ok(kinds("use code BALI10 for 10% off").includes("promo"));
});

test("leaves normal listing text alone", () => {
  assert.deepEqual(scanText("Seven slow days near Ubud, 2026-2027 season. Classes at 7.30am and 5pm. Max 14 guests."), []);
  for (const t of ["I trained at Rishikesh. My style is slow.", "We meet at noon. Lunch follows.", "Classes start at 7. Bring a mat.", "There is little phone signal in the valley."]) assert.deepEqual(scanText(t), [], t);
});

test("still finds an address written out in words", () => {
  for (const t of ["write to sari at gmail dot com", "sari @ gmail.com", "sari at gmail.com", "message me on Signal"]) assert.ok(scanText(t).length > 0, t);
});
