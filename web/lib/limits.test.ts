import { test } from "node:test";
import assert from "node:assert/strict";
import { LIMITS, looksLikeBot, since } from "./limits.ts";

test("real people fit inside every limit, and a flood doesn't", () => {
  for (const [k, [most, minutes]] of Object.entries(LIMITS)) assert.ok(most >= 3 && most / minutes <= 1, k);
});
test("the window is counted back from now", () => {
  const now = Date.parse("2027-01-01T12:00:00Z");
  assert.equal(since("post", now), "2027-01-01T11:00:00.000Z");
});
test("a form filled in by a robot is spotted", () => {
  const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  const now = 1_000_000;
  assert.equal(looksLikeBot(form({ website: "http://spam.example", at: String(now - 60_000) }), now), true, "the hidden box was filled in");
  assert.equal(looksLikeBot(form({ website: "", at: String(now - 500) }), now), true, "sent in half a second");
  assert.equal(looksLikeBot(form({ website: "", at: String(now - 8_000) }), now), false);
  assert.equal(looksLikeBot(form({}), now), false, "an older copy of the page still works");
});
