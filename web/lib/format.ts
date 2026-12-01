const SYMBOL: Record<string, string> = { gbp: "£", eur: "€", usd: "$" };

/** 89000 → "£890" (amounts are stored in pence/cents). */
export function money(amount: number, currency = "gbp"): string {
  const v = amount / 100;
  const s = Number.isInteger(v) ? v.toLocaleString("en-GB") : v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (SYMBOL[currency] ?? currency.toUpperCase() + " ") + s;
}

export function longDate(d: string | Date): string {
  const date = typeof d === "string" ? new Date(d.length === 10 ? d + "T12:00:00Z" : d) : d;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function shortDate(d: string): string {
  return new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function dateRange(a: string, b: string): string {
  const s = new Date(a + "T12:00:00Z"), e = new Date(b + "T12:00:00Z");
  const sameMonth = s.getUTCMonth() === e.getUTCMonth() && s.getUTCFullYear() === e.getUTCFullYear();
  const left = s.toLocaleDateString("en-GB", { day: "numeric", ...(sameMonth ? {} : { month: "short" }), timeZone: "UTC" });
  return `${left} – ${longDate(b).replace(/ (\d{4})$/, " $1")}`;
}

export function addDays(d: string, n: number): string {
  const x = new Date(d + "T12:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}

/** Today's date in the UK (YYYY-MM-DD). */
export function today(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((new Date(to + "T12:00:00Z").getTime() - new Date(from + "T12:00:00Z").getTime()) / 86400000);
}

export function slugify(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "retreat";
}

export function esc(s: string | null | undefined): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export const POLICY_LABEL = { flexible: "Flexible", moderate: "Moderate", strict: "Strict" } as const;
