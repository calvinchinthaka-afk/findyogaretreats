// Place names people search for that aren't written on the listings themselves.
const EUROPE = ["Portugal", "Spain", "Greece", "Italy", "France", "United Kingdom", "Ireland", "Croatia", "Germany", "Netherlands", "Austria", "Turkey", "Cyprus", "Malta", "Switzerland", "Sweden", "Norway", "Iceland"];
const ASIA = ["Indonesia", "India", "Thailand", "Sri Lanka", "Nepal", "Vietnam", "Cambodia", "Australia", "Philippines", "Japan", "New Zealand", "Malaysia", "Maldives"];
const AMERICAS = ["Costa Rica", "Mexico", "Nicaragua", "Peru", "Guatemala", "Colombia", "Brazil", "Ecuador", "Belize", "Panama"];
const AFRICA = ["Morocco", "South Africa", "Egypt", "Jordan", "Kenya", "Tanzania", "United Arab Emirates", "Israel"];

export const REGIONS: Record<string, string[]> = { europe: EUROPE, asia: ASIA, "asia & oceania": ASIA, americas: AMERICAS, "central & south america": AMERICAS, africa: AFRICA, "africa & middle east": AFRICA };
export const SHORT_FLIGHT = new Set([...EUROPE, "Morocco"]);
export const WINTER_SUN = new Set(["Indonesia", "India", "Thailand", "Sri Lanka", "Costa Rica", "Mexico", "Nicaragua", "Cambodia", "Vietnam", "Philippines", "Maldives", "South Africa"]);

const ALIASES: Record<string, string[]> = {
  bali: ["bali", "ubud", "canggu", "uluwatu", "seminyak", "sidemen", "amed", "nusa"], uk: ["united kingdom", "england", "scotland", "wales"], "united kingdom": ["united kingdom", "england", "scotland", "wales"],
  "egypt & jordan": ["egypt", "jordan"], "canary islands": ["canary", "tenerife", "lanzarote", "fuerteventura", "gran canaria"], "costa rica": ["costa rica"],
};

/** "Europe" → its countries; "Bali, Indonesia" → words to look for in the listing. */
export function placeQuery(q: string): { countries?: string[]; terms?: string[] } {
  const clean = q.replace(/\s+/g, " ").trim().toLowerCase();
  if (Object.hasOwn(REGIONS, clean)) return { countries: REGIONS[clean] };
  const first = clean.split(",")[0].trim();
  const known = (k: string) => (Object.hasOwn(ALIASES, k) ? ALIASES[k] : undefined);
  const terms = known(clean) ?? known(first) ?? [first];
  return { terms: terms.map((t) => t.replace(/[%,().:*\\"]/g, " ").trim()).filter(Boolean) };
}

/** Short words must stand alone in the title or summary: "Amed" isn't in "named", nor "Goa" in "goal". */
export function mentions(r: { title: string; summary?: string | null; location?: string | null; country?: string | null }, term: string): boolean {
  const t = term.toLowerCase(), has = (x?: string | null) => (x ?? "").toLowerCase().includes(t);
  if (has(r.location) || has(r.country)) return true;
  if (!has(r.title) && !has(r.summary)) return false;
  return t.length > 4 || new RegExp(`(?<![\\p{L}\\p{N}])${t.replace(/[^\p{L}\p{N} ]/gu, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(`${r.title} ${r.summary ?? ""}`);
}

/** "02" → the next February as "2027-02", so month links never go out of date. */
export function resolveMonth(m: string | undefined, now = new Date()): string | undefined {
  if (!m || !/^(0[1-9]|1[0-2])$/.test(m)) return m;
  const year = now.getUTCFullYear() + (Number(m) <= now.getUTCMonth() + 1 ? 1 : 0);
  return `${year}-${m}`;
}
