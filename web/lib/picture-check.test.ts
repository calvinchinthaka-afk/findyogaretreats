import { test } from "node:test";
import assert from "node:assert/strict";
import { teamPicture, withoutStock, pictureId, withoutPicture } from "./picture-check.ts";
import { RULES, rulesFor, unticked } from "./moderator-rules.ts";
import { keepsPhoto } from "./retreat-details.ts";
import { opens } from "./staff.ts";
import { sentence } from "./activity.ts";

const A = "https://x.supabase.co/storage/v1/object/public/retreat-photos/u/r/rooms/0b6f7f0e-1111-4222-8333-444455556666_1600x1200.jpg";
const B = A.replace("0b6f7f0e", "1c6f7f0e");

test("every picture has its own ID, made from its whole address", () => {
  assert.match(pictureId(A)!, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(pictureId(A), pictureId(A));
  // Reusing part of the name of a picture that has passed must not pass the new one.
  for (const u of [B, A.replace("1600x1200", "1600x1201"), A.replace("/rooms/", "/team/"), "https://images.unsplash.com/photo-1"]) assert.notEqual(pictureId(u), pictureId(A), u);
  assert.equal(pictureId(null), null); assert.equal(pictureId(""), null);
});
test("only pictures uploaded here, or our example photos, can be saved", () => {
  const own = "https://x.supabase.co", ok = (u: string) => keepsPhoto(u, own);
  assert.ok(ok(A) && ok("https://images.unsplash.com/photo-1?w=800"));
  for (const u of ["https://evil.example/beach.jpg", "https://y.supabase.co/storage/v1/object/public/retreat-photos/a.jpg", "https://x.supabase.co.evil.example/storage/v1/object/public/a.jpg", "https://images.unsplash.com.evil.example/a", "http://images.unsplash.com/a", "javascript:alert(1)", `${own}/storage/v1/object/sign/host-documents/a.jpg`]) assert.ok(!ok(u), u);
});
test("taking a picture down removes it everywhere on that page and leaves the rest", () => {
  const media = { photos: [{ url: A, show: true }, { url: B, show: true }], videos: [{ url: "https://youtu.be/x", show: true }] };
  assert.deepEqual(withoutPicture({ photo_url: A, media }, [A]), { photo_url: null, media: { photos: [{ url: B, show: true }], videos: media.videos } });
  assert.deepEqual(withoutPicture({ photos: [A, B] }, [B]), { photos: [A] });
});
test("a page without the picture is not changed", () => {
  assert.deepEqual(withoutPicture({ photo_url: B, media: { photos: [] }, photos: [] }, [A]), {});
});

test("a listing can only be approved when every point has been ticked", () => {
  const f = new FormData(), need = rulesFor("pictures", "listing");
  assert.deepEqual(unticked(f, "pictures", "listing"), need.map((r) => r.key));
  for (const r of need) f.set(`ok_${r.key}`, "on");
  assert.deepEqual(unticked(f, "pictures", "listing"), []);
  f.delete("ok_logos");
  assert.deepEqual(unticked(f, "pictures", "listing"), ["logos"]);
});
test("every moderator rule has its own key", () => {
  const keys = RULES.flatMap((g) => g.rules.map((r) => r.key));
  assert.equal(new Set(keys).size, keys.length);
});
test("only staff who look after hosts open the picture check, and all staff can read the rules", () => {
  assert.ok(opens("/moderate/pictures", ["hosts"], false) && !opens("/moderate/pictures", ["retreats"], false) && opens("/moderate/rules", [], false));
});
test("the activity log says what was done to a picture", () => {
  assert.deepEqual(sentence({ entity: "picture", action: "pass", label: "Ines Costa" }), { did: "Checked a picture from", name: "Ines Costa" });
  assert.deepEqual(sentence({ entity: "picture", action: "take_down", label: "Ines Costa" }), { did: "Took down a picture from", name: "Ines Costa" });
});

test("an address that only looks like ours is refused", () => {
  const own = "https://x.supabase.co", at = `${own}/storage/v1/object/public/`;
  for (const u of [`${at}retreat-photos/../../../../rest/v1/a.jpg`, `${at}retreat-photos/a.jpg?redirect=https://evil.example`, `${at}retreat-photos/a\\b.jpg`, `${at}other-bucket/a.jpg`, `${at}magazine/a.jpg`, `${at}retreat-photos/%2e%2e/a.jpg`, `${at}retreat-photos/a.jpg" onerror="x`]) assert.ok(!keepsPhoto(u, own), u);
  assert.ok(keepsPhoto(`${at}magazine/2026/a_1600x1200.jpg`, own, ["magazine"]), "our magazine team can use its own pictures");
});
test("a stock photo can't be added to a page, but one already on an example page stays", () => {
  const stock = "https://images.unsplash.com/photo-1?w=800", next = { title: "Calm week", photo_url: stock, images: [A, stock], details: { programme: [{ title: "Day 1", photo: stock }], team: [{ name: "Sari", photo: A }] }, media: { photos: [{ url: stock, show: true }, { url: A, show: true }] } };
  assert.deepEqual(withoutStock(next, null), { title: "Calm week", photo_url: null, images: [A], details: { programme: [{ title: "Day 1", photo: null }], team: [{ name: "Sari", photo: A }] }, media: { photos: [{ url: A, show: true }] } });
  assert.deepEqual(withoutStock(next, { images: [stock] }), next);
  assert.deepEqual(withoutStock(next, null, true), next, "our own example hosts keep theirs");
});

test("our magazine team can use our own pictures and nobody else's", () => {
  const own = "https://x.supabase.co", ok = (u: string | null) => teamPicture(u, own);
  assert.ok(ok(null) && ok("https://images.unsplash.com/photo-1?w=800") && ok(`${own}/storage/v1/object/public/magazine/journal/a_1600x1200.jpg`) && ok(A));
  for (const u of ["https://evil.example/a.jpg", "javascript:alert(1)", "//evil.example/a.jpg", "a.jpg"]) assert.ok(!ok(u), u);
});
