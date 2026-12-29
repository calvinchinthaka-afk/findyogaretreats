import { test } from "node:test";
import assert from "node:assert/strict";
import { safePath } from "./safe-next.ts";
import { contentOf } from "./retreat-content.ts";
import { listingScore } from "./listing-score.ts";
import { applicationFromForm } from "./host-application.ts";
import { detailsFromForm, videoEmbed, detailsRows, groupText } from "./retreat-details.ts";
import { mediaFromForm, shownMedia } from "./teacher-media.ts";
import { placeQuery, resolveMonth } from "./places.ts";
import { bestFits, parseFit } from "./match.ts";

test("after sign-in, people only go to pages on this site", () => {
  for (const bad of ["//evil.com", "/\\evil.com", "\\\\evil.com", "https://evil.com", "/ok\\..\\x", "/a\nb", "", null]) assert.equal(safePath(bad), "/account", String(bad));
  for (const ok of ["/host", "/host/retreats/1?x=a//b#dates", "/"]) assert.equal(safePath(ok), ok);
});

test("a listing version carries the page details but never private or status fields", () => {
  const c = contentOf({ title: "T", details: { check_in: "2pm" }, status: "live", review_note: "x", id: "1" } as never);
  assert.deepEqual(c, { title: "T", details: { check_in: "2pm" } });
});

test("listing score goes from 0 to 100", () => {
  assert.equal(listingScore({}).score, 0);
  const full = listingScore({ title: "7-Day Yin Retreat in Bali", summary: "s".repeat(60), description: "d".repeat(400), images: ["1", "2", "3", "4", "5"], inclusions: ["a", "b", "c", "d"], location: "Ubud", country: "Indonesia", styles: ["Yin"], types: ["beginner"],
    details: { program: [{ title: "Day 1", items: ["x"] }], food_about: "f".repeat(40), meals: ["Breakfast"], team: [{ name: "A", role: "B", bio: "C" }], transfers: "Included" } } as never, { rooms: [{ photos: ["p"] }], upcomingDates: 1 });
  assert.equal(full.score, 100);
});

test("host application keeps only the allowed answers", () => {
  const f = new FormData(); f.set("host_type", "centre"); f.set("per_year", "constructor"); f.set("next_date", "2027-05"); f.set("agree", "on"); f.append("help", "Photos"); f.append("help", "<script>");
  const a = applicationFromForm(f);
  assert.equal(a.type, "centre"); assert.equal(a.per_year, undefined); assert.equal(a.next_date, "2027-05"); assert.deepEqual(a.help, ["Photos"]); assert.ok(a.agreed_at);
});

test("only YouTube and Vimeo videos are embedded", () => {
  assert.equal(videoEmbed("https://youtu.be/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(videoEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(videoEmbed("https://vimeo.com/12345"), "https://player.vimeo.com/video/12345?dnt=1");
  for (const bad of ["https://evil.com/watch?v=dQw4w9WgXcQ", "javascript:alert(1)", "https://youtu.be/\"><script>", "http://youtu.be/dQw4w9WgXcQ", ""]) assert.equal(videoEmbed(bad), null, bad);
});

test("extras and group size are read from the form and shown to moderators", () => {
  const f = new FormData(); f.set("min_group", "6"); f.set("max_group", "14"); f.append("extra_name", "Massage"); f.append("extra_price", "£35"); f.append("extra_about", ""); f.append("extra_name", ""); f.append("extra_price", "£1");
  const d = detailsFromForm(f);
  assert.equal(groupText(d), "6 to 14 guests"); assert.equal(d.extras?.length, 1);
  assert.ok(detailsRows(d).some(([k, v]) => k === "Optional extras" && v.includes("Massage")));
});

test("places: regions, aliases and 'City, Country'", () => {
  assert.ok(placeQuery("Europe").countries?.includes("Portugal"));
  assert.ok(placeQuery("Bali, Indonesia").terms?.includes("ubud"));
  assert.deepEqual(placeQuery("Portugal").terms, ["portugal"]);
  assert.deepEqual(placeQuery("a%,b").terms, ["a"]);
});

test("month links always point to the next one coming", () => {
  const now = new Date("2026-12-25T12:00:00Z");
  assert.equal(resolveMonth("02", now), "2027-02"); assert.equal(resolveMonth("12", now), "2027-12"); assert.equal(resolveMonth("2027-03", now), "2027-03"); assert.equal(resolveMonth(undefined, now), undefined);
});

test("quiz: women-only first when asked, trainings only when wanted", () => {
  const base = { styles: ["Hatha"], level: "all", days: 7, country: "Greece", dates: [{ price_pp_pence: 90000 }], room_options: [{ kind: "shared", sleeps: 1 }] };
  const list = [{ ...base, title: "Plain", types: ["beginner"] }, { ...base, title: "Women", types: ["women_only"] }, { ...base, title: "TTC", types: ["teacher_training"], days: 28 }];
  assert.deepEqual(bestFits(list, parseFit("00310")!).map((x) => x.r.title), ["Women", "Plain"]);
  assert.ok(!bestFits(list, parseFit("00110")!).some((x) => x.r.title === "Women"));
  assert.equal(bestFits(list, parseFit("33013")!)[0].r.title, "TTC");
  assert.equal(parseFit("9999"), null);
});

test("teacher pages show only ticked pictures and videos, six and two at most", () => {
  const f = new FormData();
  const pic = (n: number) => `https://example.supabase.co/p${n}.jpg`;
  for (let n = 1; n <= 14; n++) { f.append("media_photo", pic(n)); if (n !== 2) f.append("media_photo_show", pic(n)); }
  f.append("media_photo", "javascript:alert(1)");
  f.set("media_video_0", "https://youtu.be/dQw4w9WgXcQ"); f.set("media_video_1", "https://vimeo.com/12345"); f.set("media_video_show_1", "on");
  const { media } = mediaFromForm(f);
  assert.equal(media.photos!.length, 12);
  assert.deepEqual(shownMedia(media), { photos: [1, 3, 4, 5, 6, 7].map(pic), videos: ["https://player.vimeo.com/video/12345?dnt=1"] });
  f.set("media_video_0", "https://example.com/video");
  assert.ok(mediaFromForm(f).error);
  assert.deepEqual(shownMedia(undefined), { photos: [], videos: [] });
});
