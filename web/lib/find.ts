// Yoga style and food filters for the search page.
type Listing = { styles?: string[] | null; details?: { diets?: string[] } | null };
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const teaches = (r: Listing, style: string): boolean => (r.styles ?? []).some((s) => same(s, style));

/** Only what the host has said they can cook. Vegan food is vegetarian too. */
export const feeds = (r: Listing, diet: string): boolean => (r.details?.diets ?? []).some((d) => same(d, diet) || (same(diet, "Vegetarian") && same(d, "Vegan")));

/** What to offer in a list: what live retreats really have, most common first, plus whatever the guest already chose. */
export function choices(lists: (string[] | null | undefined)[], chosen?: string): string[] {
  const seen = new Map<string, { label: string; n: number }>();
  for (const x of lists.flatMap((l) => l ?? [])) { const k = x.trim().toLowerCase(), e = seen.get(k); if (e) e.n++; else if (k) seen.set(k, { label: x.trim(), n: 1 }); }
  const out = [...seen.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).map((x) => x.label);
  return chosen && /^[\p{L}][\p{L} -]{1,29}$/u.test(chosen) && !out.some((x) => same(x, chosen)) ? [...out, chosen] : out;
}
