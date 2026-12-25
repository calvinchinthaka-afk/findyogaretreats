// Journal article text → parts of the page. Everything lives in the article body, so the
// moderators' editor needs no extra boxes:
//
//   Updated: 2026-12-25            (optional; only when the article has really been changed)
//   Photo: Golden cliffs at Lagos  (optional; describes the cover photo)
//
//   Question: When is the best time to go?   (optional; shown near the top with its short answer)
//   Answer: 40 to 60 words that make sense on their own.
//
//   ## Heading · > quote · - list item · | table | row | · [link text](https://…)
//
//   Q: A question?                 (frequently asked questions, shown at the end)
//   A: The answer.

export type Inline = { text: string; href?: string };
export type Block =
  | { type: "h2" | "h3" | "quote" | "p"; parts: Inline[] }
  | { type: "list"; items: Inline[][] }
  | { type: "table"; head: string[]; rows: string[][] };
export type ParsedArticle = {
  updated: string | null; coverAlt: string | null; question: string | null; answer: Inline[] | null;
  blocks: Block[]; faqs: { q: string; a: Inline[] }[]; text: string;
};

const SAFE = /^(https:\/\/|\/(?!\/)|#)/;

/** [text](link) → link parts. Only https, same-site and #anchor links are kept as links. */
export function inline(s: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of s.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    out.push(SAFE.test(m[2]) ? { text: m[1], href: m[2] } : { text: m[1] });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}
export const plain = (parts: Inline[]) => parts.map((p) => p.text).join("");

export function parseArticle(body: string): ParsedArticle {
  const r: ParsedArticle = { updated: null, coverAlt: null, question: null, answer: null, blocks: [], faqs: [], text: "" };
  for (const raw of body.replace(/\r\n/g, "\n").split(/\n{2,}/)) {
    let t = raw.trim();
    if (!r.blocks.length && !r.question) {
      t = t.split("\n").filter((l) => {
        const m = l.match(/^(Updated|Photo):\s*(.+)$/);
        if (!m) return true;
        if (m[1] === "Photo") r.coverAlt = m[2].trim();
        else if (/^\d{4}-\d{2}-\d{2}$/.test(m[2].trim())) r.updated = m[2].trim();
        return false;
      }).join("\n").trim();
    }
    if (!t) continue;
    const main = t.match(/^Question:\s*(.+)\nAnswer:\s*([\s\S]+)$/);
    if (main && !r.question) { r.question = main[1].trim(); r.answer = inline(main[2].trim().replace(/\n/g, " ")); continue; }
    const faq = t.match(/^Q:\s*(.+)\nA:\s*([\s\S]+)$/);
    if (faq) { r.faqs.push({ q: faq[1].trim(), a: inline(faq[2].trim().replace(/\n/g, " ")) }); continue; }
    const lines = t.split("\n").map((l) => l.trim());
    if (lines.length > 1 && lines.every((l) => l.startsWith("|") && l.endsWith("|"))) {
      const rows = lines.map((l) => l.slice(1, -1).split("|").map((c) => c.trim()));
      r.blocks.push({ type: "table", head: rows[0], rows: rows.slice(1) });
    } else if (lines.every((l) => l.startsWith("- "))) r.blocks.push({ type: "list", items: lines.map((l) => inline(l.slice(2))) });
    else if (t.startsWith("### ")) r.blocks.push({ type: "h3", parts: inline(t.slice(4)) });
    else if (t.startsWith("## ")) r.blocks.push({ type: "h2", parts: inline(t.slice(3)) });
    else if (t.startsWith("> ")) r.blocks.push({ type: "quote", parts: inline(t.slice(2)) });
    else r.blocks.push({ type: "p", parts: inline(t) });
  }
  r.text = r.blocks.map((b) => (b.type === "list" ? b.items.map(plain).join(" ") : b.type === "table" ? "" : plain(b.parts))).join(" ");
  return r;
}

/** Old address ↔ new address, so links keep working before and after an article is renamed. */
const RENAMED: [string, string][] = [
  ["demo-first-retreat-guide", "first-yoga-retreat-what-to-expect"],
  ["demo-algarve-guide", "best-time-to-visit-the-algarve"],
];
export const otherSlug = (slug: string) => RENAMED.find((p) => p.includes(slug))?.find((x) => x !== slug) ?? null;

/** Stories about invented people, there to show how the Journal will look. */
export const isExampleStory = (a: { slug: string; kind: string }) => a.slug.startsWith("demo-") && ["story", "graduate", "spotlight", "host_of_season"].includes(a.kind);
