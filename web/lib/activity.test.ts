import test from "node:test";
import assert from "node:assert/strict";
import { change, compare, clock, dateChanges, dayEnd, dayStart, isDay, linkFor, listingChanges, mergeChanges, photoChange, roomChanges, ruleChanges, sentence } from "./activity.ts";
import { accessText, areasOf, isArea, opens } from "./staff.ts";

test("staff only get what is ticked, and admins get everything", () => {
  assert.equal(areasOf(["guest", "admin"], []).length, 6);
  assert.deepEqual(areasOf(["guest", "moderator"], ["magazine", "money"]), ["magazine"]);
  assert.deepEqual(areasOf(["guest", "moderator"], null), []);
  assert.deepEqual(areasOf(["guest", "host"], ["bookings"]), []);
  assert.deepEqual(areasOf(null, ["bookings"]), []);
  assert.ok(isArea("hosts") && !isArea("money") && !isArea("toString"));
  assert.equal(accessText(["moderator"], ["hosts", "messages"]), "Moderator: Hosts, Messages");
  assert.equal(accessText(["guest"], ["hosts"]), "No staff access");
  assert.ok(opens("/moderate", [], false) && opens("/moderate/activity", [], false) && opens("/community/1", [], false));
  assert.ok(opens("/moderate/hosts/1", ["hosts"], false) && !opens("/moderate/hosts/1", ["retreats"], false) && !opens("/moderate/bookings?q=x", ["hosts"], false));
  assert.ok(!opens("/moderate/team", ["retreats", "hosts", "bookings", "community", "magazine", "messages"], false) && opens("/moderate/team", [], true));
});

test("a change shows before and after, and nothing when it reads the same", () => {
  assert.deepEqual(change("Title", "A", "B"), [{ what: "Title", from: "A", to: "B" }]);
  assert.deepEqual(change("Styles", ["Yin", "Hatha"], ["Yin", "Hatha"]), []);
  assert.deepEqual(change("Summary", null, ""), []);
  assert.deepEqual(change("Description", "One\n\nTwo", "One\r\n\r\nTwo "), []);
  assert.deepEqual(change("Facilities", "Pool, Wi-fi, Garden", "Garden, Pool, Wi-fi"), []);
  const long = "x".repeat(400);
  const [c] = change("Description", long + "old", long + "new");
  assert.ok(c.from.endsWith("old") && c.to.endsWith("new") && c.from.startsWith("…"));
});

test("private fields say they changed, never what they say", () => {
  const got = compare({ name: "Villa", wifi: "secret1" }, { name: "Villa", wifi: "secret2" }, [["name", "Name"], ["wifi", "Wi-Fi"]], ["wifi"]);
  assert.deepEqual(got, [{ what: "Wi-Fi", from: "Set", to: "Changed" }]);
  assert.ok(!JSON.stringify(got).includes("secret"));
});

test("prices and dates keep the old figure", () => {
  const d = { id: "1", start_date: "2027-05-12", end_date: "2027-05-18", capacity: 10, price_pp_pence: 90000, deposit_pp_pence: 20000, status: "open" };
  assert.deepEqual(dateChanges([d], [d]), []);
  const [c] = dateChanges([d], [{ ...d, price_pp_pence: 95000 }]);
  assert.match(c.from, /£900 each/); assert.match(c.to, /£950 each/); assert.match(c.what, /12 – 18 May 2027/);
  const both = dateChanges([d], [{ ...d, id: "", start_date: "2027-06-01", end_date: "2027-06-07" }]);
  assert.equal(both.length, 2); assert.equal(both[0].from, ""); assert.equal(both[1].to, "");
  assert.match(dateChanges([d], [{ ...d, end_date: "2027-05-19" }])[0].to, /^12 – 19 May 2027: /);
});

test("listings, rooms, rules and photos", () => {
  const base = { title: "Yin by the sea", days: 7, images: ["a", "b"], types: ["wellness"], cancellation_policy: "moderate" as const, balance_rule: "30_days_before" as const, details: { max_group: 10 } };
  assert.deepEqual(listingChanges(base, base), []);
  assert.deepEqual(listingChanges(base, { ...base, cancellation_policy: "strict", details: { max_group: 12 } }).map((c) => [c.what, c.from, c.to]), [["Cancellation policy", "Moderate", "Strict"], ["Group size", "Up to 10 guests", "Up to 12 guests"]]);
  assert.deepEqual(photoChange("Photos", ["a", "b"], ["b", "c", "d"]), [{ what: "Photos", from: "2 photos", to: "3 photos (changed)" }]);
  assert.match(photoChange("Photos", ["a", "b"], ["b", "a"])[0].to, /new order/);
  const room = { id: "r", name: "Twin", supplement_pence: 0, kind: "private", sleeps: 2, active: true };
  assert.match(roomChanges([room], [{ ...room, supplement_pence: 5000 }])[0].to, /£50 extra/);
  assert.equal(roomChanges([{ ...room, active: false }], []).length, 0);
  const rules = ruleChanges({ moves: false }, { moves: true, night: { price_pence: 8000, max: 3 } });
  assert.deepEqual(rules.map((c) => c.what), ["Extra nights", "Guests can move their date"]);
});

test("saves close together become one line", () => {
  const one = mergeChanges([{ what: "Title", from: "A", to: "B" }], [{ what: "Title", from: "B", to: "C" }, { what: "Days", from: "5", to: "7" }]);
  assert.deepEqual(one, [{ what: "Title", from: "A", to: "C" }, { what: "Days", from: "5", to: "7" }]);
  assert.deepEqual(mergeChanges(one, [{ what: "Title", from: "C", to: "A" }]).map((c) => c.what), ["Days"]);
});

test("sentences and links", () => {
  assert.deepEqual(sentence({ entity: "retreat", action: "approve", label: "Yin by the sea" }), { did: "Approved the listing", name: "Yin by the sea" });
  assert.deepEqual(sentence({ entity: "host", action: "certificate_pass", label: "Sari" }), { did: "Passed the teaching certificate check for", name: "Sari" });
  assert.equal(sentence({ entity: "host", action: "venue_call_sent", label: "Sari" }).did, "Asked for a venue call for");
  assert.equal(sentence({ entity: "host", action: "certificate_sent", label: "Sari" }).did, "Sent a teaching certificate for");
  assert.equal(sentence({ entity: "booking", action: "hold", label: "FYR-1" }).did, "Put money on hold for booking");
  assert.equal(sentence({ entity: "odd_thing", action: "did_this", label: null }).did, "Did this odd thing");
  assert.equal(linkFor({ entity: "retreat", entity_id: "abc", label: null, link: null }), "/moderate/retreats/abc");
  assert.equal(linkFor({ entity: "x", entity_id: null, label: null, link: "//evil.example" }), null);
  assert.equal(linkFor({ entity: "x", entity_id: null, label: null, link: "https://evil.example" }), null);
});

test("days are UK days, in winter and in summer time", () => {
  assert.equal(dayStart("2026-12-31"), "2026-12-31T00:00:00.000Z");
  assert.equal(dayStart("2027-07-01"), "2027-06-30T23:00:00.000Z");
  assert.equal(dayEnd("2027-03-28"), "2027-03-28T23:00:00.000Z"); // the clocks go forward that morning
  assert.equal(dayStart("2027-10-31"), "2027-10-30T23:00:00.000Z");
  assert.equal(clock("2027-07-01T12:05:00Z"), "13:05");
  assert.ok(isDay("2027-02-28") && !isDay("2027-02-30") && !isDay("x"));
});
