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
