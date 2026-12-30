import { test } from "node:test";
import assert from "node:assert/strict";
import { demoRoles, isDemoEmail, usableRoles } from "./demo.ts";

test("moderator and admin example sign-ins are shut unless both settings are on", () => {
  assert.deepEqual(demoRoles(false, false), []);
  assert.deepEqual(demoRoles(false, true), []);
  assert.deepEqual(demoRoles(true, false), ["guest", "host"]);
  assert.deepEqual(demoRoles(true, true), ["guest", "host", "moderator", "admin"]);
});

test("example accounts lose moderator access when shut; real accounts keep theirs", () => {
  assert.deepEqual(usableRoles("admin@demo.findyogaretreats.com", ["guest", "admin"], false), ["guest"]);
  assert.deepEqual(usableRoles("Moderator@Demo.FindYogaRetreats.com", ["guest", "moderator"], false), ["guest"]);
  assert.deepEqual(usableRoles("moderator@demo.findyogaretreats.com", ["guest", "moderator"], true), ["guest", "moderator"]);
  assert.deepEqual(usableRoles("owner@example.com", ["guest", "admin"], false), ["guest", "admin"]);
  assert.equal(isDemoEmail("someone@demo.findyogaretreats.com.evil.com"), false);
});
