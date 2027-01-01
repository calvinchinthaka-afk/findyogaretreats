import { test } from "node:test";
import assert from "node:assert/strict";
import { heldBecause, messageDecision } from "./held.ts";
import { opens } from "./staff.ts";
import { sentence } from "./activity.ts";

test("a host's community post waits for a moderator", () => {
  assert.equal(heldBecause("Is March dry in Ubud?", { trust_status: "standard" }, false), "host");
  assert.equal(heldBecause("Is March dry in Ubud?", { trust_status: "new" }, false), "host");
});
test("a trusted host's post goes live, unless it has contact details in it", () => {
  assert.equal(heldBecause("Is March dry in Ubud?", { trust_status: "trusted" }, false), null);
  assert.equal(heldBecause("Write to sari@gmail.com", { trust_status: "trusted" }, false), "contact");
});
test("guests post straight away, and staff aren't held for their own team", () => {
  assert.equal(heldBecause("Is March dry in Ubud?", null, false), null);
  assert.equal(heldBecause("Is March dry in Ubud?", { trust_status: "new" }, true), null);
});
test("before a booking, a message with contact details is stopped and flagged", () => {
  for (const t of ["Call me on 07912 345 678", "calvin@gmail", "find me on insta @sari.yoga"]) assert.deepEqual(messageDecision(t, false), { stop: true, flag: true }, t);
});
test("after a booking, contact details are fine but booking around the site is still flagged", () => {
  assert.deepEqual(messageDecision("Call me on 07912 345 678 when you land", true), { stop: false, flag: false });
  assert.deepEqual(messageDecision("It's cheaper if you book direct next time", true), { stop: false, flag: true });
});
test("a normal message is left alone", () => assert.deepEqual(messageDecision("Is there a vegan menu?", false), { stop: false, flag: false }));
test("staff who look after messages open reports and flagged messages", () => {
  for (const p of ["/moderate/reports", "/moderate/flagged"]) assert.ok(opens(p, ["messages"], false) && !opens(p, ["retreats"], false), p);
});
test("the log says what was decided about a message, and never what was in it", () => {
  assert.deepEqual(sentence({ entity: "message", action: "keep_back", label: "Casa Sol" }), { did: "Kept back a message in a conversation with", name: "Casa Sol" });
  assert.deepEqual(sentence({ entity: "message", action: "deliver", label: "Casa Sol" }), { did: "Delivered a message in a conversation with", name: "Casa Sol" });
});
