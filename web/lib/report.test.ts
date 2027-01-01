import { test } from "node:test";
import assert from "node:assert/strict";
import { fromText, readReport, reportText, samePage, REPORT_KINDS } from "./report.ts";

const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

test("a report keeps what it's about and which page", () => {
  const r = readReport(form({ kind: "scam", page: "/retreats/slow-bali", what: "They asked me to pay by bank transfer.", email: "a@example.com", name: "Ana" }));
  assert.ok("value" in r);
  assert.deepEqual(r.value, { kind: "scam", page: "/retreats/slow-bali", what: "They asked me to pay by bank transfer.", email: "a@example.com", name: "Ana" });
});
test("people can report without giving a name or email", () => {
  const r = readReport(form({ kind: "photos", what: "These photos are of another hotel." }));
  assert.ok("value" in r && r.value.email === "" && r.value.name === "" && r.value.page === "");
});
test("a report needs a reason and a few words, and a real email if one is given", () => {
  for (const o of [{ kind: "nope", what: "Something is wrong here" }, { kind: "scam", what: "x" }, { kind: "scam", what: "Something is wrong here", email: "not-an-email" }]) assert.ok("error" in readReport(form(o as Record<string, string>)), JSON.stringify(o));
});
test("robots that fill in the hidden box are turned away", () => assert.ok("error" in readReport(form({ kind: "scam", what: "Buy my things now", website: "http://spam" }))));
test("only a page on our own site is kept, never another address", () => {
  const S = "https://www.findyogaretreats.com";
  assert.equal(samePage("/retreats/slow-bali?d=1", S), "/retreats/slow-bali");
  assert.equal(samePage(`${S}/community/12#a-3`, S), "/community/12");
  for (const x of ["https://evil.example/retreats/x", "//evil.example/x", "javascript:alert(1)", "", null, `${S}/report`]) assert.equal(samePage(x, S), "", String(x));
});
test("scams and safety come first in the list of reasons", () => assert.deepEqual(Object.keys(REPORT_KINDS).slice(0, 2), ["scam", "unsafe"]));
test("a saved report reads back the same", () => {
  const r = { kind: "photos", page: "/hosts/casa-sol", what: "Line one\n\nPage: /somewhere-else", email: "", name: "" };
  assert.deepEqual(fromText(reportText(r)), { reason: REPORT_KINDS.photos, page: "/hosts/casa-sol", what: r.what });
  assert.equal(fromText(reportText({ ...r, page: "" })).page, "");
});
