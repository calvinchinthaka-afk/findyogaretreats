import { test } from "node:test";
import assert from "node:assert/strict";
import { needsCheck, waitingChanges } from "./change-check.ts";
import { opens } from "./staff.ts";
import { sentence } from "./activity.ts";

const row = (entity: string, action: string, host_id = "h1", last_at = "2026-12-31T10:00:00Z") => ({ entity, action, host_id, last_at });

test("anything a host puts on their pages is flagged", () => {
  for (const [e, a] of [["retreat", "create"], ["retreat", "rooms"], ["retreat", "dates"], ["retreat", "rules"], ["retreat", "calendar"], ["retreat", "team"], ["retreat", "archive"], ["teacher", "create"], ["teacher", "edit"],
    ["teacher", "remove"], ["host", "apply"], ["host", "profile"], ["venue", "create"], ["venue", "edit"], ["schedule", "publish"]]) assert.ok(needsCheck(row(e, a)), `${e}.${a}`);
});
test("things with their own queue, or about one guest, aren't flagged twice", () => {
  for (const [e, a] of [["retreat", "edit"], ["retreat", "submit"], ["retreat", "withdraw"], ["host", "insurance_sent"], ["host", "payout_setup"], ["merch", "approve"], ["booking", "arrange"], ["thread", "reply"], ["schedule", "download"], ["community_post", "ask"], ["community_answer", "answer"]]) assert.ok(!needsCheck(row(e, a)), `${e}.${a}`);
});
test("a kind of change we haven't thought of is flagged, not missed", () => assert.ok(needsCheck(row("retreat", "something_new"))));
test("checking a host clears what they did before it, and not what they do after", () => {
  const before = row("retreat", "rooms"), after = row("retreat", "dates", "h1", "2026-12-31T12:00:00Z"), other = row("teacher", "edit", "h2");
  const got = waitingChanges([after, before, other], [{ host_id: "h1", last_at: "2026-12-31T11:00:00Z" }, { host_id: "h1", last_at: "2026-12-30T11:00:00Z" }]);
  assert.deepEqual([...got], [["h1", [after]], ["h2", [other]]]);
});
test("staff who look after hosts open the queue, and the log says it was checked", () => {
  assert.ok(opens("/moderate/changes", ["hosts"], false) && !opens("/moderate/changes", ["community"], false));
  assert.deepEqual(sentence({ entity: "host", action: "changes_checked", label: "Casa Sol" }), { did: "Checked the latest changes by the host", name: "Casa Sol" });
});
test("changes by a trusted host don't wait for a moderator", () => {
  const rows = [{ ...row("retreat", "rooms"), host: { trust_status: "trusted" } }, { ...row("retreat", "rooms", "h2"), host: { trust_status: "standard" } }];
  assert.deepEqual([...waitingChanges(rows, []).keys()], ["h2"]);
});
