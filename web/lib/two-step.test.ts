import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedRoles } from "./two-step.ts";

const real = "someone@example.com", demo = "moderator@demo.findyogaretreats.com";

test("staff powers only work once the code from their phone has been checked", () => {
  for (const role of ["moderator", "admin"]) {
    assert.deepEqual(allowedRoles(real, ["guest", role], "aal1", false), { roles: ["guest"], needsCode: true });
    assert.deepEqual(allowedRoles(real, ["guest", role], undefined, false), { roles: ["guest"], needsCode: true }, "no level counts as not checked");
    assert.deepEqual(allowedRoles(real, ["guest", role], "aal2", false), { roles: ["guest", role], needsCode: false });
  }
});
test("guests and hosts are never asked for a code", () => {
  assert.deepEqual(allowedRoles(real, ["guest", "host", "teacher"], "aal1", false), { roles: ["guest", "host", "teacher"], needsCode: false });
});
test("example staff stay shut on the live site, and need no phone on a copy with no real data", () => {
  assert.deepEqual(allowedRoles(demo, ["moderator"], "aal2", false), { roles: [], needsCode: false });
  assert.deepEqual(allowedRoles(demo, ["moderator"], "aal1", true), { roles: ["moderator"], needsCode: false });
  assert.deepEqual(allowedRoles(real, ["admin"], "aal1", true), { roles: [], needsCode: true }, "a real account still needs its code there");
});
test("the activity log shows when two-step login is set up, changed or reset", async () => {
  const { sentence } = await import("./activity.ts");
  const say = (action: string) => sentence({ entity: "profile", action, label: "Marcus Bell" });
  assert.deepEqual(say("two_step_add"), { did: "Added a phone for two-step login:", name: "Marcus Bell" });
  assert.deepEqual(say("two_step_remove"), { did: "Removed a phone from two-step login:", name: "Marcus Bell" });
  assert.deepEqual(say("two_step_reset"), { did: "Reset two-step login for", name: "Marcus Bell" });
});
