// Finds contact details and "go around us" wording in listing text and messages (media policy §5.7,
// anti-bypass §5.8). Pure function: regex only. Flags go to a person to review; nothing is auto-banned.
export interface ScanFlag { kind: "email" | "url" | "phone" | "social" | "bypass" | "promo"; match: string }

const WORD_DIGITS = "(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)";
const RULES: [ScanFlag["kind"], RegExp][] = [
  ["email", /[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\])\s*[a-z0-9-]+(?:\.[a-z0-9-]+)*(?:\.[a-z]{2,}|\s*(?:\(dot\)|\[dot\]|\sdot\s)\s*[a-z]{2,})/gi],
  // The plain word "at" needs a spelled-out "dot" too, or "We meet at noon. Lunch follows." would count.
  ["email", /[a-z0-9._%+-]+\sat\s[a-z0-9-]+\s*(?:\(dot\)|\[dot\]|\sdot\s)\s*[a-z]{2,}/gi],
  ["url", /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|co\.uk|net|org|io|me|yoga|retreat|life|studio)\b/gi],
  ["phone", /(?:\+|00)?\d[\d\s().-]{7,}\d/g],
  ["phone", new RegExp(`\\b${WORD_DIGITS}(?:[\\s,-]+${WORD_DIGITS}){5,}\\b`, "gi")],
  ["social", /(?:^|\s)@[a-z0-9._]{3,}|\b(?:insta(?:gram)?|ig|facebook|fb|whats\s?app|telegram|tiktok)\b|\b(?:on|via|by|my)\s+signal\b|\bsignal\s+(?:me|app|number)\b/gi],
  ["bypass", /\bbook(?:ing)?\s+direct(?:ly)?\b|\b(?:pay|transfer|send)\s+(?:me\s+)?(?:directly|by bank|via (?:bank|paypal|revolut|wise))\b|\boff\s?(?:the\s)?platform\b|\bcheaper\s+(?:if you book|direct)/gi],
  ["promo", /\b(?:promo|discount|coupon|voucher)\s*code\b|\buse code\b/gi],
];

export function scanText(text: string | null | undefined): ScanFlag[] {
  if (!text) return [];
  const out: ScanFlag[] = [];
  for (const [kind, re] of RULES) for (const m of text.matchAll(re)) {
    const match = m[0].trim();
    if (kind === "phone" && /^\d{4}\s?[-–]\s?\d{4}$/.test(match)) continue;          // year ranges like 2026-2027
    if (kind === "phone" && /\d/.test(match) && match.replace(/\D/g, "").length < 9) continue;
    if (!out.some((f) => f.match === match)) out.push({ kind, match });
  }
  return out;
}

export function scanFields(fields: Record<string, string | string[] | null | undefined>) {
  return Object.entries(fields).flatMap(([field, v]) => scanText(Array.isArray(v) ? v.join("\n") : v).map((f) => ({ field, ...f })));
}
