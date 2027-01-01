import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanJpeg, fit, pictureName, smallerWidths, tooBig } from "./picture.ts";

const seg = (marker: number, body: string) => { const b = Buffer.from(body, "latin1"); return Buffer.concat([Buffer.from([0xff, marker, (b.length + 2) >> 8, (b.length + 2) & 255]), b]); };
const SOI = Buffer.from([0xff, 0xd8]), JFIF = seg(0xe0, "JFIF\0\x01\x01\0\0\x01\0\x01\0\0"), TABLE = seg(0xdb, "table"), ADOBE = seg(0xee, "Adobe\0d\0\0\0\0\x01");
const SCAN = Buffer.concat([seg(0xda, "scan"), Buffer.from([1, 2, 0xff, 0, 0xff, 0xe1, 3, 0xff, 0xd9])]);

test("hidden details are cut out and the picture itself is left alone", () => {
  const dirty = Buffer.concat([SOI, JFIF, seg(0xe1, "Exif\0\0GPS 51.5"), seg(0xe1, "http://ns.adobe.com/xap/1.0/ owner"), seg(0xe2, "ICC_PROFILE"), seg(0xed, "Photoshop caption"), seg(0xfe, "taken at home"), ADOBE, TABLE, SCAN]);
  assert.deepEqual(Buffer.from(cleanJpeg(dirty)), Buffer.concat([SOI, JFIF, ADOBE, TABLE, SCAN]));
});
test("a clean picture comes back the same", () => {
  const clean = Buffer.concat([SOI, JFIF, TABLE, SCAN]);
  assert.deepEqual(Buffer.from(cleanJpeg(clean)), clean);
});
test("a file that is not a whole JPEG is refused, never passed on unchecked", () => {
  assert.throws(() => cleanJpeg(Buffer.from("\x89PNG....", "latin1")));
  assert.throws(() => cleanJpeg(Buffer.concat([SOI, Buffer.from([0xff, 0xe1, 0xff, 0xff, 1])])));
});
test("pictures shrink to fit, keep their shape and never grow", () => {
  assert.deepEqual(fit(4032, 3024, 1600), [1600, 1200]);
  assert.deepEqual(fit(3024, 4032, 1600), [1200, 1600]);
  assert.deepEqual(fit(900, 600, 1600), [900, 600]);
  assert.deepEqual(fit(5000, 2, 1600), [1600, 1]);
});
test("smaller copies are only made when they save something", () => {
  assert.deepEqual(smallerWidths(1600), [480, 960]);
  assert.deepEqual(smallerWidths(1200), [480]);
  assert.deepEqual(smallerWidths(500), []);
});
test("the file name says how big the picture is", () => {
  assert.equal(pictureName("a-b", 1600, 1200), "a-b_1600x1200.jpg");
  assert.equal(pictureName("a-b", 1600, 1200, 480), "a-b_1600x1200-480.jpg");
});
test("a picture over 10 MB is not sent, and the person is told what to do", () => {
  assert.equal(tooBig("beach.jpg", 10 * 1024 * 1024), "");
  assert.equal(tooBig("beach.jpg", 14.2 * 1024 * 1024), "beach.jpg is 14.2 MB, and photos can be up to 10 MB. Please make it smaller, then upload it again.");
  assert.match(tooBig("beach.jpg", 10 * 1024 * 1024 + 1), /is just over 10 MB/);
  assert.match(tooBig("cover.pdf", 12 * 1024 * 1024, "files"), /^cover.pdf is 12 MB, and files can be/);
});
