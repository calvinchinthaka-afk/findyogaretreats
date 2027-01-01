import { test } from "node:test";
import assert from "node:assert/strict";
import { socialUrl, socialFromForm, shownSocial } from "./social.ts";
import { programmesFromForm, MAX_PROGRAMMES } from "./programmes.ts";
import { changeSaved, isId, MAX_SAVED, readSaved, writeSaved } from "./saved-cookie.ts";
import { COUNTRY_PAGES, countryBySlug, countryHref, linkCountries, mentions, theCountry, travelAdvice } from "./destinations.ts";
import { teacherChecks } from "./teacher-checks.ts";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("social pages become one tidy address", () => {
  assert.equal(socialUrl("instagram", "@sari.yoga"), "https://www.instagram.com/sari.yoga/");
  assert.equal(socialUrl("instagram", "instagram.com/sari.yoga?igsh=abc"), "https://www.instagram.com/sari.yoga/");
  assert.equal(socialUrl("youtube", "https://m.youtube.com/@SariYoga"), "https://www.youtube.com/@SariYoga");
  assert.equal(socialUrl("youtube", "https://youtube.com/channel/UCabcdefghijklmnopqrstuv"), "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv");
  assert.equal(socialUrl("tiktok", "https://www.tiktok.com/@sari"), "https://www.tiktok.com/@sari");
  assert.equal(socialUrl("facebook", "https://www.facebook.com/SariYoga/"), "https://www.facebook.com/SariYoga");
  assert.equal(socialUrl("pinterest", "https://www.pinterest.co.uk/sariyoga/"), "https://www.pinterest.com/sariyoga/");
});

test("anything that isn't the person's own page is refused", () => {
  for (const bad of ["https://linktr.ee/sari", "https://sari.com", "sari.com", "https://instagram.com.evil.com/sari", "https://evil.com/instagram.com/sari", "javascript:alert(1)", "https://www.instagram.com/p/abc123/", "https://user:pw@instagram.com/sari", "http://instagram.com:8080/sari", "https://www.instagram.com/sari/tagged/book", "+44 7700 900123", "explore", "a b"])
    assert.equal(socialUrl("instagram", bad), null, bad);
  assert.equal(socialUrl("facebook", "https://www.facebook.com/sharer.php?u=x"), null);
  assert.equal(socialUrl("youtube", "https://www.youtube.com/watch?v=abc"), null);
});

test("the form names the box that is wrong, and saved links are checked again before they are shown", () => {
  const f = new FormData(); f.set("social_instagram", "sari"); f.set("social_youtube", "https://sari.com");
  assert.match(socialFromForm(f).error!, /YouTube/);
  assert.deepEqual(shownSocial({ instagram: "javascript:alert(1)", tiktok: "https://www.tiktok.com/@sari" } as never).map((x) => x.key), ["tiktok"]);
  assert.deepEqual(shownSocial(null), []);
});

test("programmes keep their details together and stop at the limit", () => {
  const f = new FormData();
  for (let i = 0; i < 12; i++) { f.append("prog_name", i === 1 ? "" : `Class ${i}`); f.append("prog_kind", i === 2 ? "nonsense" : "course"); f.append("prog_length", `${i} weeks`); f.append("prog_about", ""); }
  const p = programmesFromForm(f);
  assert.equal(p.length, MAX_PROGRAMMES);
  assert.deepEqual(p[1], { name: "Class 2", kind: "class", length: "2 weeks", about: undefined });
});

test("saved items survive the cookie, and rubbish in it is ignored", () => {
  const items = [{ kind: "retreat" as const, id: id(1) }, { kind: "teacher" as const, id: id(2) }];
  assert.deepEqual(readSaved(writeSaved(items)), items);
  assert.deepEqual(readSaved(`x.${id(1)}~r.nope~r.${id(3)}~r.${id(3)}~`), [{ kind: "retreat", id: id(3) }]);
  assert.deepEqual(readSaved(undefined), []);
  assert.deepEqual(changeSaved(items, items[0], false), [items[1]]);
  assert.deepEqual(changeSaved(items, items[0], true), [items[1], items[0]]);
  let many: typeof items = []; for (let i = 0; i < 60; i++) many = changeSaved(many, { kind: "retreat", id: id(i) }, true) as typeof items;
  assert.equal(many.length, MAX_SAVED); assert.equal(many.at(-1)!.id, id(59));
  assert.ok(writeSaved(many).length < 3800, "fits in one cookie");
  assert.equal(isId("../../x"), false);
});

test("country pages have unique addresses and links go to them", () => {
  assert.equal(new Set(COUNTRY_PAGES.map((c) => c.slug)).size, COUNTRY_PAGES.length);
  assert.equal(countryBySlug("costa-rica")?.name, "Costa Rica");
  assert.equal(countryBySlug("constructor"), null);
  assert.equal(countryHref("Portugal"), "/destinations/portugal");
  assert.equal(countryHref("Fiji & Samoa"), "/search?q=Fiji%20%26%20Samoa");
  assert.equal(linkCountries('<a href="/search?q=Sri%20Lanka"><a href="/search?q=Marrakech"><a href="/search?q=Spain&type=x">'), '<a href="/destinations/sri-lanka"><a href="/search?q=Marrakech"><a href="/search?q=Spain&type=x">');
  assert.equal(theCountry("Netherlands"), "the Netherlands");
  assert.equal(travelAdvice(countryBySlug("united-kingdom")!), null);
});

test("a teacher added by a host never borrows the host's own checks", () => {
  const rows = ["certificate", "id", "insurance"].map((type) => ({ host_id: "h", type, status: "passed", note: null, checked_at: "2026-12-01", expires_at: null }));
  const certs = [{ name: "RYT-200" }];
  assert.equal(teacherChecks(certs, rows).checks.find((c) => c.label === "Teaching certificate")?.ok, true);
  const added = teacherChecks(certs, rows, true);
  assert.ok(added.checks.every((c) => !c.ok), "nothing shows as checked");
  assert.equal(added.checkedOn, null);
  assert.equal(teacherChecks([{ name: "RYT-200", verified: true }], rows, true).checks[0].ok, true);
});

test("a country is only mentioned by whole words, and by the names people use", () => {
  const c = (s: string) => countryBySlug(s)!;
  assert.equal(mentions(c("indonesia"), "Best time to go to Bali"), true);
  assert.equal(mentions(c("india"), "Two weeks in Indiana"), false);
  assert.equal(mentions(c("united-kingdom"), "Short breaks in Scotland"), true);
  for (const x of COUNTRY_PAGES) assert.equal(mentions(x, "A woman's first retreat: main questions, Romania? no"), x.name === "Romania", x.name);
});
