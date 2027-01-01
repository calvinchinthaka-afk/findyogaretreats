import { test } from "node:test";
import assert from "node:assert/strict";
import { photo } from "./photo.ts";

test("Unsplash photos come in several widths", () => {
  const p = photo("https://images.unsplash.com/photo-1?auto=format&fit=crop&w=1400&q=70", "100vw");
  assert.match(p.srcSet!, /photo-1\?auto=format&fit=crop&w=480&q=70&cs=tinysrgb 480w/);
  assert.match(p.src!, /w=800/);
});
test("uploaded photos stay as they are, and a missing one gives nothing", () => {
  assert.deepEqual(photo("https://x.supabase.co/a.jpg", "100vw"), { src: "https://x.supabase.co/a.jpg" });
  assert.deepEqual(photo(null, "100vw"), {});
});
test("a photo can be cropped to its frame, keeping only sizes a card needs", () => {
  const p = photo("https://images.unsplash.com/photo-1?auto=format&fit=crop&w=1200&h=630&q=70", "290px", "3:4");
  assert.match(p.src!, /w=800&q=70&ar=3:4&cs=tinysrgb$/);
  assert.ok(!p.srcSet!.includes("h=630") && !p.srcSet!.includes("1600w"));
});
test("a shrunk upload offers each of its sizes, so phones get the small one", () => {
  const at = "https://x.supabase.co/storage/v1/object/public/retreat-photos/u/r/a-b_1600x1200";
  assert.deepEqual(photo(`${at}.jpg`, "300px", "4:3"), { sizes: "300px", srcSet: `${at}-480.jpg 480w, ${at}-960.jpg 960w, ${at}.jpg 1600w`, src: `${at}.jpg` });
});
test("a small upload, and a look-alike name on another site, keep their one size", () => {
  const small = "https://x.supabase.co/storage/v1/object/public/profile-photos/u/a_500x500.jpg", other = "https://example.com/a_1600x1200.jpg";
  assert.deepEqual(photo(small, "120px"), { src: small });
  assert.deepEqual(photo(other, "120px"), { src: other });
});
test("a wide upload in a tall frame is cropped, so the browser is told to pick a bigger copy", () => {
  const at = "https://x.supabase.co/storage/v1/object/public/retreat-photos/u/r/a-b_1600x1200";
  assert.equal(photo(`${at}.jpg`, "290px", "3:4").srcSet, `${at}-480.jpg 270w, ${at}-960.jpg 540w, ${at}.jpg 900w`);
  assert.equal(photo(`${at}.jpg`, "290px", "16:9").srcSet, `${at}-480.jpg 480w, ${at}-960.jpg 960w, ${at}.jpg 1600w`);
});
