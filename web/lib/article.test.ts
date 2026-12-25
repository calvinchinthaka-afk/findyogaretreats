import { test } from "node:test";
import assert from "node:assert/strict";
import { parseArticle, inline, plain, otherSlug, isExampleStory } from "./article.ts";

test("an article splits into dates, question, blocks and questions", () => {
  const a = parseArticle("Updated: 2026-12-25\nPhoto: Cliffs at dusk\n\nQuestion: When should I go?\nAnswer: In May.\n\n## Weather\n\nWarm and [dry](https://example.org/x).\n\n- One\n- Two\n\n| Month | High |\n| May | 24 |\n\nQ: Is it busy?\nA: Less so in May.");
  assert.equal(a.updated, "2026-12-25");
  assert.equal(a.coverAlt, "Cliffs at dusk");
  assert.equal(a.question, "When should I go?");
  assert.equal(plain(a.answer!), "In May.");
  assert.deepEqual(a.blocks.map((b) => b.type), ["h2", "p", "list", "table"]);
  assert.deepEqual(a.faqs.map((f) => f.q), ["Is it busy?"]);
});
test("plain older articles still work", () => {
  const a = parseArticle("Hello there.\n\n> A quote");
  assert.deepEqual(a.blocks.map((b) => b.type), ["p", "quote"]);
  assert.equal(a.updated, null);
});
test("unsafe links lose their link", () => {
  assert.deepEqual(inline("[x](javascript:alert)"), [{ text: "x" }]);
  assert.deepEqual(inline("[x](//evil.example)"), [{ text: "x" }]);
});
test("renamed articles are found from either address", () => {
  assert.equal(otherSlug("demo-algarve-guide"), "best-time-to-visit-the-algarve");
  assert.equal(otherSlug("best-time-to-visit-the-algarve"), "demo-algarve-guide");
  assert.equal(otherSlug("something-else"), null);
  assert.equal(isExampleStory({ slug: "demo-graduate-chloe", kind: "graduate" }), true);
  assert.equal(isExampleStory({ slug: "demo-algarve-guide", kind: "guide" }), false);
});
