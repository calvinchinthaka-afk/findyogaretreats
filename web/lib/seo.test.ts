import { test } from "node:test";
import assert from "node:assert/strict";
import { describe as d, shared, withBrand, britishTime } from "./seo.ts";

test("descriptions stay within the limit and end cleanly", () => {
  const s = d(["A calm week in Bali", null, "Small group", "x".repeat(200)]);
  assert.equal(s, "A calm week in Bali. Small group.");
  const long = d(["word ".repeat(80)]);
  assert.ok(long.length <= 158 && long.endsWith("word…"));
});
test("the site name is added only when it fits", () => {
  assert.equal(withBrand("Sari Dewi, Yoga Teacher"), "Sari Dewi, Yoga Teacher | FindYogaRetreats");
  assert.equal(withBrand("7-Day Jungle Reset: Yoga, Breathwork & Balinese Healing"), "7-Day Jungle Reset: Yoga, Breathwork & Balinese Healing");
});
test("times are written the British way", () => {
  assert.equal(britishTime("2:00 PM"), "2pm");
  assert.equal(britishTime("from 11:30 AM"), "from 11.30am");
  assert.equal(britishTime("after lunch"), "after lunch");
});
test("a shared link always has the site name, its own address and a photo", () => {
  const o = shared({ type: "profile", title: "Sari Dewi", images: [null] }) as unknown as Record<string, unknown>;
  assert.deepEqual([o.siteName, o.locale, o.type, o.url, o.title], ["FindYogaRetreats", "en_GB", "profile", "./", "Sari Dewi"]);
  assert.equal((o.images as { width: number }[])[0].width, 1200);
  assert.deepEqual((shared({ images: ["https://x/a.jpg"] }) as unknown as { images: string[] }).images, ["https://x/a.jpg"]);
});
