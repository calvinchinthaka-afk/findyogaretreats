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

test("finds the ways people hide an email or phone number", () => {
  for (const t of ["calvin@gmail", "my email is sari.yoga@outlook", "insta:@sari.yoga", "(@sariyoga)", "sari＠gmail.com", "sari\u200b@gmail.com", "0 7 9 1 2 3 4 5 6 7 8", "zero double seven nine one two three four", "o7912 345678", "my number is 07912-345-678"])
    assert.ok(scanText(t).length > 0, t);
});
test("times, prices and dates with an at sign or digits aren't contact details", () => {
  for (const t of ["Class @ 7am then brunch @ 11.30", "Meet @ the shala", "£1,250 per person, £250 deposit", "12 March 2027 to 19 March 2027", "From 12/03/2027 to 19/03/2027", "Rooms 1, 2, 3, 4 and 5"]) assert.deepEqual(scanText(t), [], t);
});

test("finds links, whatever they end in, and sees through backslashes", () => {
  for (const t of ["evil.ru/offer", "book at bit.ly/abc123", "see sariyoga.shop", "http:\\\\evil.example\\pay", "hxxps://evil.example", "sariyoga dot com", "sari\\@gmail.com", "079\\12 345\\678", "www\\.sariyoga\\.com"]) assert.ok(scanText(t).length > 0, t);
});
test("ordinary slashes and backslashes are left alone", () => {
  for (const t of ["and/or", "tea/coffee", "Open 24/7", "Arrive 12/05/2027", "vegan \\ vegetarian", "yoga\\meditation", "¯\\_(ツ)_/¯", "Breakfast, lunch and dinner. Sauna/steam room", "Twin/double", "Level 1/2", "Yoga helps: sleep, focus and calm"]) assert.deepEqual(scanText(t), [], t);
});

test("a message made to be slow to read is still checked quickly", () => {
  for (const t of ["a.", "a-", "a.a/", "1 ", "one ", "a@", "hxxp:", "a dot ", "+", "www."]) { const from = performance.now(); scanText(t.repeat(Math.ceil(20_000 / t.length))); const took = performance.now() - from; assert.ok(took < 400, `${JSON.stringify(t)} took ${Math.round(took)} ms`); }
});
