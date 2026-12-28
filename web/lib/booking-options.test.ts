import test from "node:test";
import assert from "node:assert/strict";
import { canStillBook, chosenExtras, chosenNights, lastBookingDay, moveBlock, openDates, openFromForm, priceOn, rulesFromForm, unitsNeeded, type BookingOptions } from "./booking-options.ts";
import { quote } from "./pricing.ts";
import { contentFromForm, submitProblems, scanContent } from "./retreat-form.ts";
import { levelsOf, levelText } from "./retreat-details.ts";
import { findAirports } from "./airports.ts";
import { isPublished } from "./retreat-form.ts";

const form = (o: Record<string, string | string[]>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x); return f; };

test("extras are read from the form, and bad rows are explained", () => {
  const ok = rulesFromForm(form({ sx_id: ["", "keepme12"], sx_name: ["Pickup", "Massage"], sx_kind: ["transfer", "extra"], sx_about: ["", "On site"], sx_price: ["30", "45.50"], sx_per: ["booking", "person"], sx_max: ["1", "3"], night_price: "80", night_max: "3", notice_days: "7", moves: "on" }));
  assert.equal(ok.error, undefined);
  assert.equal(ok.value!.extras!.length, 2);
  assert.equal(ok.value!.extras![1].id, "keepme12");
  assert.equal(ok.value!.extras![1].price_pence, 4550);
  assert.match(ok.value!.extras![0].id, /^[a-z0-9]{6,12}$/);
  assert.deepEqual(ok.value!.night, { price_pence: 8000, max: 3 });
  assert.match(rulesFromForm(form({ sx_name: ["Pickup"], sx_price: ["0"] })).error!, /price/);
  assert.match(rulesFromForm(form({ night_price: "80" })).error!, /extra nights/);
});

const open = { on: true, from: "2027-01-01", weekdays: [6], places: 6, price_pence: 90000, deposit_pence: 20000, early_days: 60, early_off_pence: 5000,
  seasons: [{ from: "2027-07-01", to: "2027-08-31", price_pence: 120000 }], blocked: [{ from: "2027-02-01", to: "2027-02-10" }] };

test("an open calendar makes the right dates and prices", () => {
  const dates = openDates(open, 7, "2026-12-28", [{ start_date: "2027-03-06", end_date: "2027-03-12" }]);
  assert.equal(dates[0].start_date, "2027-01-02");
  assert.equal(dates[0].end_date, "2027-01-08");
  assert.ok(dates.every((d) => new Date(d.start_date).getUTCDay() === 6 && d.start_date <= "2027-12-28"));
  const starts = dates.map((d) => d.start_date);
  assert.ok(!starts.includes("2027-02-06") && !starts.includes("2027-01-30") && starts.includes("2027-01-23") && starts.includes("2027-02-13"));
  assert.ok(!starts.includes("2027-03-06"), "a set group date takes its own week");
  const july = dates.find((d) => d.start_date === "2027-07-03")!;
  assert.equal(july.price_pp_pence, 120000);
  assert.equal(july.early_price_pp_pence, 115000);
  assert.equal(july.early_until, "2027-05-04");
  assert.deepEqual(openDates({ ...open, on: false }, 7, "2026-12-28"), []);
});

test("open calendar mistakes are caught", () => {
  const base = { open_on: "on", open_from: "2027-01-01", open_weekday: ["6"], open_places: "6", open_price: "900", open_deposit: "200" };
  assert.equal(openFromForm(form(base)).error, undefined);
  assert.match(openFromForm(form({ ...base, open_weekday: [] })).error!, /arrival day/);
  assert.match(openFromForm(form({ ...base, open_deposit: "950" })).error!, /deposit/);
  assert.match(openFromForm(form({ ...base, season_from: "2027-02-01", season_to: "2027-01-01", season_price: "5" })).error!, /season/);
  assert.equal(openFromForm(form({})).value!.on, false);
});

test("last day to book, notice and early prices", () => {
  const d = { start_date: "2027-05-10", status: "open", book_by: null as string | null };
  assert.equal(lastBookingDay(d), "2027-05-09");
  assert.equal(lastBookingDay(d, { notice_days: 14 }), "2027-04-26");
  assert.equal(lastBookingDay({ ...d, book_by: "2027-04-01" }, { notice_days: 14 }), "2027-04-01");
  assert.ok(canStillBook(d, null, "2027-05-09") && !canStillBook(d, null, "2027-05-10"));
  const p = { price_pp_pence: 100000, early_price_pp_pence: 90000, early_until: "2027-02-01" };
  assert.deepEqual([priceOn(p, "2027-02-01"), priceOn(p, "2027-02-02")], [90000, 100000]);
});

test("extras chosen by a guest stay within the host's limits", () => {
  const o: BookingOptions = { extras: [{ id: "abcdef", kind: "extra", name: "Massage", price_pence: 4000, per: "person", max: 2 }, { id: "ghijkl", kind: "transfer", name: "Pickup", price_pence: 3000, per: "booking", max: 1 }], night: { price_pence: 8000, max: 3 } };
  assert.deepEqual(chosenExtras("abcdef:9,ghijkl:-2,zzz:4", o, 2).map((x) => x.qty), [4]);
  assert.deepEqual(chosenExtras("ghijkl:abc", o, 2), []);
  assert.deepEqual([chosenNights("9", o), chosenNights("2", {}), chosenNights("x", o)], [3, 0, 0]);
  assert.deepEqual([unitsNeeded({ kind: "private", sleeps: 2 }, 3), unitsNeeded({ kind: "dorm", sleeps: 8 }, 3)], [2, 3]);
});

test("extras and nights are added to the total and paid at the right time", () => {
  const base = { pricePp: 100000, depositPp: 20000, guests: 2, startDate: "2027-06-01", bookedOn: "2027-01-01", extras: [{ qty: 2, unit_pence: 4000 }], nights: 1, nightPp: 8000 };
  const later = quote({ ...base, balanceRule: "30_days_before" });
  assert.deepEqual([later.stay, later.nights, later.extras, later.total, later.payNow, later.balance], [200000, 16000, 8000, 224000, 40000, 184000]);
  const arrival = quote({ ...base, balanceRule: "on_arrival" });
  assert.deepEqual([arrival.payNow, arrival.balance, arrival.balanceOnArrival], [64000, 160000, true]);
  const soon = quote({ ...base, balanceRule: "30_days_before", bookedOn: "2027-05-20" });
  assert.deepEqual([soon.payNow, soon.balance, soon.payInFull], [224000, 0, true]);
});

test("a booking can only move while a full refund is still possible", () => {
  const b = { status: "confirmed", cancellation_policy: "moderate" as const };
  assert.equal(moveBlock(b, "2027-06-01", { moves: true }, "2027-05-01"), null);
  assert.match(moveBlock(b, "2027-06-01", { moves: true }, "2027-05-10")!, /too close/);
  assert.match(moveBlock(b, "2027-06-01", {}, "2027-01-01")!, /doesn’t offer/);
  assert.match(moveBlock({ ...b, moved_at: "2027-01-01" }, "2027-06-01", { moves: true }, "2027-01-02")!, /already/);
});

test("the listing form reads the new questions", () => {
  const c = contentFromForm(form({ title: "Seven days by the sea", days: "7", levels: ["beginner", "intermediate"], guests: "women", types: ["surf_yoga", "women_only", "made_up"], suits: ["Couples", "Nope"], age_min: "18", drinks: ["Coffee"],
    day_title: ["Day 1: Arrive", "", ""], day_items: ["Tea\n- Yoga", "Swim", ""], day_photo: ["", "", ""], team_name: ["Ana"], team_role: ["Teacher"], team_bio: ["Hello"], team_photo: ["javascript:alert(1)"] }));
  assert.equal(c.level, "beginner");
  assert.deepEqual(c.types, ["surf_yoga", "women_only"]);
  assert.deepEqual(c.details!.suits, ["Couples"]);
  assert.deepEqual(c.details!.program, [{ title: "Day 1: Arrive", items: ["Tea", "Yoga"] }, { title: "Day 2", items: ["Swim"] }]);
  assert.equal(c.details!.team![0].photo, undefined);
  assert.deepEqual(submitProblems(c).map((x) => x.field), ["country", "location", "description", "photos-images", "inclusions"]);
  assert.equal(contentFromForm(form({ title: "x", levels: ["beginner", "intermediate", "advanced"] })).level, "all");
  assert.ok(scanContent(contentFromForm(form({ title: "Nice retreat", special: "Email me at ana@example.com" }))).length > 0);
});

test("levels work for old and new listings", () => {
  assert.deepEqual(levelsOf({ level: "all" }), ["beginner", "intermediate", "advanced"]);
  assert.equal(levelText({ level: "beginner", details: { levels: ["beginner", "intermediate"] } }), "Beginners and intermediate");
  assert.equal(levelText({ level: "all" }), "All levels");
});

test("airports are found by town, code and without accents", () => {
  assert.equal(findAirports("fao")[0].code, "FAO");
  assert.equal(findAirports("malaga")[0].code, "AGP");
  assert.ok(findAirports("rishikesh").some((a) => a.code === "DED"));
  assert.deepEqual(findAirports("   "), []);
});

test("a live retreat always waits for review, even without an approved version on record", () => {
  assert.equal(isPublished({ status: "live", published_version_id: null }), true);
  assert.equal(isPublished({ status: "archived", published_version_id: "v1" }), true);
  assert.equal(isPublished({ status: "draft", published_version_id: null }), false);
  assert.equal(isPublished({ status: "in_review", published_version_id: null }), false);
});
