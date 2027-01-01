import { test } from "node:test";
import assert from "node:assert/strict";
import { securityHeaders } from "./security-headers.ts";

const of = (name: string, dev = false) => securityHeaders("https://x.supabase.co", dev).find((h) => h.key === name)?.value ?? "";
const part = (name: string) => of("Content-Security-Policy").split("; ").find((p) => p.startsWith(`${name} `))?.split(" ").slice(1) ?? [];

test("browsers only load pictures from our own store and our example photos", () => {
  const from = part("img-src");
  for (const x of ["'self'", "https://x.supabase.co", "https://images.unsplash.com"]) assert.ok(from.includes(x), x);
  assert.ok(!from.includes("*") && !from.includes("https:"));
});
test("scripts from other sites can't run, and nobody can frame our pages", () => {
  assert.ok(!part("script-src").some((x) => x === "*" || x === "https:" || x === "'unsafe-eval'"));
  assert.deepEqual(part("object-src"), ["'none'"]); assert.deepEqual(part("base-uri"), ["'self'"]); assert.deepEqual(part("frame-ancestors"), ["'self'"]);
  assert.equal(of("X-Frame-Options"), "SAMEORIGIN"); assert.equal(of("X-Content-Type-Options"), "nosniff");
});
test("the videos, map, sign-in and payment pages we use still open", () => {
  for (const x of ["https://www.youtube-nocookie.com", "https://player.vimeo.com", "https://maps.google.com", "https://www.google.com"]) assert.ok(part("frame-src").includes(x), x);
  for (const x of ["https://x.supabase.co", "wss://x.supabase.co"]) assert.ok(part("connect-src").includes(x), x);
  for (const x of ["'self'", "https://*.stripe.com", "https://x.supabase.co"]) assert.ok(part("form-action").includes(x), x);
});
