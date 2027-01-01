// Showing prices in a guest's own money. Every price is in pounds, and every payment is taken in pounds:
// this only adds a rough guide next to it.
export const CURRENCIES: Record<string, { name: string; sign: string }> = {
  EUR: { name: "Euros", sign: "€" }, USD: { name: "US dollars", sign: "US$" }, AUD: { name: "Australian dollars", sign: "A$" }, CAD: { name: "Canadian dollars", sign: "CA$" },
  NZD: { name: "New Zealand dollars", sign: "NZ$" }, CHF: { name: "Swiss francs", sign: "CHF " }, SEK: { name: "Swedish kronor", sign: "SEK " }, NOK: { name: "Norwegian kroner", sign: "NOK " },
  DKK: { name: "Danish kroner", sign: "DKK " }, PLN: { name: "Polish zloty", sign: "PLN " }, INR: { name: "Indian rupees", sign: "₹" }, SGD: { name: "Singapore dollars", sign: "S$" }, ZAR: { name: "South African rand", sign: "R" },
};
export const CURRENCY_COOKIE = "fyr_currency";
export interface Rates { date: string; rates: Record<string, number> }
/** What the pages need: the currency, and how much of it one pound buys. */
export interface Guide { code: string; perPound: number }

export const pickCurrency = (v: string | undefined): string | null => (v && Object.hasOwn(CURRENCIES, v) ? v : null);

/** The European Central Bank's daily list, which says what one euro is worth in each currency. */
export function parseEcb(xml: string): Rates | null {
  const date = xml.match(/<Cube time=['"](\d{4}-\d{2}-\d{2})['"]/)?.[1];
  const rates: Record<string, number> = { EUR: 1 };
  for (const [, code, rate] of xml.matchAll(/<Cube currency=['"]([A-Z]{3})['"] rate=['"]([\d.]+)['"]/g)) if (Number(rate) > 0) rates[code] = Number(rate);
  return date && rates.GBP ? { date, rates } : null;
}

export const perPound = (r: Rates, code: string): number | null => (Object.hasOwn(r.rates, code) && r.rates.GBP ? r.rates[code] / r.rates.GBP : null);

/** 89000 pence → "about €1,068". Nothing at all when there's no rate. */
export function about(pence: number, g: Guide | null | undefined): string | null {
  const c = g && CURRENCIES[g.code];
  return c && pence > 0 ? `about ${c.sign}${Math.round((pence / 100) * g.perPound).toLocaleString("en-GB")}` : null;
}
