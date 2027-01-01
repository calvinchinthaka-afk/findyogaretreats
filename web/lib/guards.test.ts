import { test } from "node:test";
import assert from "node:assert/strict";
import { exampleShut, mixesExample } from "./demo.ts";
import { ownCase } from "./staff.ts";
import { heard, say } from "./say.ts";
import { throttle } from "./throttle.ts";
import { heldBecause } from "./held.ts";
import { teacherChecks } from "./teacher-checks.ts";
import { roughly } from "./place-rough.ts";

test("example accounts stop working the moment example sign-ins are switched off", () => {
  assert.equal(exampleShut("host1@demo.findyogaretreats.com", false), true);
  assert.equal(exampleShut("Host1@DEMO.findyogaretreats.com", false), true);
  assert.equal(exampleShut("host1@demo.findyogaretreats.com", true), false);
  assert.equal(exampleShut("someone@example.com", false), false);
});
test("a real person never deals with an example account, because anyone can sign in as one", () => {
  const ex = "host1@demo.findyogaretreats.com";
  assert.equal(mixesExample("real@example.com", ex), true);
  assert.equal(mixesExample(ex, "real@example.com"), true);
  assert.equal(mixesExample("guest1@demo.findyogaretreats.com", ex), false);
  assert.equal(mixesExample("real@example.com", "host@example.com"), false);
  assert.equal(mixesExample("real@example.com", ""), false, "a host without an account yet");
});
test("nobody on the team decides on their own host account", () => {
  assert.equal(ownCase({ id: "a", profile: { roles: ["moderator"] } }, "a"), true);
  assert.equal(ownCase({ id: "a", profile: { roles: ["moderator"] } }, "b"), false);
  assert.equal(ownCase({ id: "a", profile: { roles: ["moderator"] } }, null), false);
  assert.equal(ownCase({ id: "a", profile: { roles: ["admin"] } }, "a"), false, "an admin may be the only member of staff");
});
test("only our own messages are shown from a link", () => {
  const sent = new URLSearchParams(`error=${say("Couldn’t save: 50% & more.", "k")}`).get("error")!;
  assert.equal(heard(sent, "k"), "Couldn’t save: 50% & more.");
  for (const fake of ["Your account is locked. Ring this number", sent + "!", "abcdefghijklmnop.Your account is locked", sent.replace("Couldn", "Xouldn")]) assert.equal(heard(fake, "k"), "Something went wrong. Please try again.");
  assert.equal(heard(undefined, "k"), "");
});
test("a throttle lets the first few through and then waits", () => {
  const ok = throttle(3, 1000);
  assert.deepEqual([ok("a", 0), ok("a", 10), ok("a", 20), ok("a", 30), ok("b", 30), ok("a", 1005)], [true, true, true, false, true, true]);
});
test("posts from the shared example accounts wait for a moderator", () => {
  assert.equal(heldBecause("Is the food good?", null, false, true), "example");
  assert.equal(heldBecause("Is the food good?", null, false, false), null);
});
test("a certificate is only ticked when our team has checked that exact one", () => {
  const passed = [{ type: "certificate", status: "passed", checked_at: "2026-12-01" }] as unknown as Parameters<typeof teacherChecks>[1];
  const one = teacherChecks([{ name: "Yoga Alliance E-RYT 500" }], passed).checks;
  assert.equal(one.find((c) => /E-RYT 500/.test(c.label))?.ok, false, "typed in after the check");
  assert.equal(one.find((c) => c.label === "Teaching certificate")?.ok, true);
  assert.equal(teacherChecks([{ name: "RYT 200", verified: true }], passed).checks.find((c) => /RYT 200/.test(c.label))?.ok, true);
});
test("the map shows the area, not the door", () => {
  assert.equal(roughly(-8.4321987, 115.2765432), "-8.43,115.28");
  assert.equal(roughly(0, 0), "0.00,0.00");
});
