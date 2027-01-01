import { test } from "node:test";
import assert from "node:assert/strict";
import { healthClaims } from "./health.ts";
import { scanContent, contentFromForm } from "./retreat-form.ts";
import { autoReview } from "./listing-review.ts";
import { rulesFor } from "./moderator-rules.ts";

test("finds medical claims and healing promises", () => {
  for (const t of ["Our breathwork cures anxiety", "A week that will heal your trauma", "Yoga treats depression", "This diet reverses diabetes", "Guaranteed healing in 7 days", "Come off your medication", "Clinically proven to end back pain", "It replaces therapy"]) assert.ok(healthClaims(t).length > 0, t);
});
test("ordinary yoga words aren't health claims", () => {
  for (const t of ["Sound healing on the last night", "Massage treatments at the spa", "Cured ham and local cheese", "A calm week to rest and feel better", "Secure parking", "Treat yourself to a slow morning", "Tell us about any injury or medication"]) assert.deepEqual(healthClaims(t), [], t);
});
test("a health claim in a listing is flagged to the host and the moderator", () => {
  const f = new FormData(); f.set("title", "Seven days of slow yoga in Ubud"); f.set("description", "Our breathwork cures anxiety.");
  const c = contentFromForm(f);
  assert.ok(scanContent(c).some((x) => x.kind === "health" && x.field === "description"));
  assert.match(autoReview(c).find((x) => x.field === "description")!.note, /health claim/);
});
test("the moderator list covers reviews and photos of guests and children", () => {
  assert.ok(rulesFor("reviews").length >= 3);
  assert.ok(rulesFor("pictures").some((r) => /under 18/.test(r.text)));
});

test("a long text made to be slow is still checked quickly", () => {
  for (const t of ["cures ", "heal ", "a ", "cure your ", "treats and "]) { const from = performance.now(); healthClaims(t.repeat(Math.ceil(20_000 / t.length))); const took = performance.now() - from; assert.ok(took < 400, `${t} took ${Math.round(took)} ms`); }
});
