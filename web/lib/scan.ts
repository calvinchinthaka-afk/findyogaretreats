// Finds contact details and "go around us" wording in listing text and messages (media policy §5.7,
// anti-bypass §5.8). Pure function: regex only. Flags go to a person to review; nothing is auto-banned.
export interface ScanFlag { kind: "email" | "url" | "phone" | "social" | "bypass" | "promo"; match: string }

const WORD_DIGITS = "(?:double|triple|zero|oh|one|two|three|four|five|six|seven|eight|nine)";
// Each rule starts only at the beginning of a word, "(?<!…)", so a long message made to be slow can't keep the server busy.
const RULES: [ScanFlag["kind"], RegExp][] = [
  ["email", /(?<![a-z0-9._%+-])[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\])\s*[a-z0-9-]+(?:\.[a-z0-9-]+)*(?:\.[a-z]{2,}|\s*(?:\(dot\)|\[dot\]|\sdot\s)\s*[a-z]{2,})/gi],
  // The plain word "at" needs a spelled-out "dot" too, or "We meet at noon. Lunch follows." would count.
  ["email", /(?<![a-z0-9._%+-])[a-z0-9._%+-]+\sat\s[a-z0-9-]+\s*(?:\(dot\)|\[dot\]|\sdot\s)\s*[a-z]{2,}/gi],
  // Half an address, such as "sari@gmail". A time straight after the sign is left alone.
  ["email", /(?<![a-z0-9._%+-])[a-z0-9._%+-]+@(?!\d)[a-z0-9-]{2,}/gi],
  ["url", /\b(?:h(?:tt|xx)ps?:|www\.)\S+|(?<![a-z0-9-])[a-z0-9-]+\.(?:com|co\.uk|net|org|io|me|yoga|retreat|life|studio|shop|site|online|xyz|info|biz|ly|ru|uk|eu)\b/gi],
  // Any other web address, as long as something follows its slash: "name.anything/page". "And/or" and "tea/coffee" have no dot.
  ["url", /(?<![a-z0-9-])[a-z0-9-]+\.[a-z]{2,}\/[a-z0-9]\S*/gi],
  ["url", /(?<![a-z0-9-])[a-z0-9-]+\s*(?:\(dot\)|\[dot\]|\sdot\s)\s*(?:com|net|org|co|io|yoga)\b/gi],
  ["phone", /(?:\+|00)?\d[\d\s().-]{7,}\d/g],
  ["phone", new RegExp(`\\b${WORD_DIGITS}(?:[\\s,-]+${WORD_DIGITS}){5,}\\b`, "gi")],
  ["social", /(?<![a-z0-9._%+-])@(?!\d{1,2}(?:[.:]\d{2})?\s?(?:am|pm)?\b)[a-z0-9._]{3,}|\b(?:insta(?:gram)?|ig|facebook|fb|whats\s?app|telegram|tiktok)\b|\b(?:on|via|by|my)\s+signal\b|\bsignal\s+(?:me|app|number)\b/gi],
  ["bypass", /\bbook(?:ing)?\s+direct(?:ly)?\b|\b(?:pay|transfer|send)\s+(?:me\s+)?(?:directly|by bank|via (?:bank|paypal|revolut|wise))\b|\boff\s?(?:the\s)?platform\b|\bcheaper\s+(?:if you book|direct)/gi],
  ["promo", /\b(?:promo|discount|coupon|voucher)\s*code\b|\buse code\b/gi],
];

export function scanText(text: string | null | undefined): ScanFlag[] {
  if (!text) return [];
  const out: ScanFlag[] = [];
  // Full-width signs, invisible characters and backslashes are common ways to hide an address. Only this check reads past them; the text itself is kept as written.
  text = text.normalize("NFKC").replace(/[\\\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "");
  for (const [kind, re] of RULES) for (const m of text.matchAll(re)) {
    const match = m[0].trim();
    if (kind === "phone" && /^\d{4}\s?[-–]\s?\d{4}$/.test(match)) continue;          // year ranges like 2026-2027
    if (kind === "phone" && /\d/.test(match) && match.replace(/\D/g, "").length < 9) continue;
    if (!out.some((f) => f.match === match || (f.kind === kind && f.match.includes(match)))) out.push({ kind, match });
  }
  return out;
}

export function scanFields(fields: Record<string, string | string[] | null | undefined>) {
  return Object.entries(fields).flatMap(([field, v]) => scanText(Array.isArray(v) ? v.join("\n") : v).map((f) => ({ field, ...f })));
}
