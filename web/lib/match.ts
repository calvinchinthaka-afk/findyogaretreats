// The 60-second quiz. Five answers (0–3 each) scored against real listings; every reason shown is a fact on the listing.
import { levelsOf, type RetreatDetails } from "./retreat-details.ts";
import { SHORT_FLIGHT, WINTER_SUN } from "./places.ts";

export type Fit = [level: number, need: number, who: number, budget: number, where: number];
type Listing = { title: string; types: string[]; styles: string[]; level: string; details?: RetreatDetails | null; days: number; country: string | null; dates: { price_pp_pence: number }[]; room_options: { kind?: string | null; sleeps?: number | null }[] };

export function parseFit(s?: string): Fit | null {
  return s && /^[0-3]{5}$/.test(s) ? ([...s].map(Number) as Fit) : null;
}

export function fitScore(r: Listing, [level, need, who, budget, where]: Fit): { score: number; reasons: string[] } | null {
  const training = r.types.includes("teacher_training"), women = r.types.includes("women_only");
  if (training && level !== 3 && need !== 3) return null;      // nobody wants a month-long training by surprise
  if (women && who === 1) return null;
  if (r.details?.guests === "men" && who === 3) return null;
  let score = 0; const reasons: string[] = [];
  const hit = (ok: boolean, points: number, why: string) => { if (ok) { score += points; reasons.push(why); } };
  const has = (re: RegExp) => re.test(`${r.title} ${r.styles.join(" ")}`);

  const levels = levelsOf(r);
  if (level <= 1) hit(r.types.includes("beginner") || levels.includes("beginner"), r.level === "beginner" || r.types.includes("beginner") ? 3 : 2, r.level === "all" ? "All levels welcome" : "Good for beginners");
  else if (level === 2) hit(levels.includes("intermediate"), 2, r.level === "all" ? "All levels welcome" : "Intermediate level");
  else hit(training || (r.level !== "all" && levels.includes("advanced")), 3, training ? "Teacher training" : "Advanced level");

  if (need === 0) hit(r.types.includes("meditation_silent") || has(/yin|restorative|meditation|silent|slow/i), 4, "Quiet and restful");
  if (need === 1) hit(r.types.includes("surf_yoga") || has(/surf|hik|swim/i), 4, "Yoga with adventure");
  if (need === 2) hit(r.types.includes("detox_wellness") || has(/detox|ayurved|spa|reset/i), 4, "A proper reset");
  if (need === 3) hit(training || r.level === "advanced" || r.days >= 10, 4, training ? "Go deeper with a training" : "Time to go deeper");

  if (who === 0) hit(r.room_options.some((o) => (o.sleeps ?? 1) === 1 || o.kind === "shared" || o.kind === "dorm"), 1, "Rooms for solo travellers");
  if (who === 1) hit(r.room_options.some((o) => (o.sleeps ?? 1) >= 2 && o.kind !== "shared" && o.kind !== "dorm"), 2, "Private rooms for two");
  if (who === 3) hit(women, 6, "Women only");

  const from = r.dates.length ? Math.min(...r.dates.map((d) => d.price_pp_pence)) / 100 : null;
  const cap = [500, 1000, 2000, Infinity][budget];
  if (from !== null && from > cap * 1.15) score -= 5;
  else if (budget === 3) hit(r.types.includes("luxury"), 3, "Luxury");
  else hit(from !== null && from <= cap, 3, `Under £${cap.toLocaleString("en-GB")}`);

  const c = r.country ?? "";
  if (where === 0) { if (SHORT_FLIGHT.has(c)) hit(true, 3, "Short flight from the UK"); else score -= 4; }
  if (where === 1) hit(!!c && !SHORT_FLIGHT.has(c), 1, "Worth the longer flight");
  if (where === 2) hit(WINTER_SUN.has(c), 2, "Winter sun");
  return { score, reasons };
}

export function bestFits<T extends Listing>(list: T[], fit: Fit, limit = 6): { r: T; reasons: string[] }[] {
  return list.flatMap((r) => { const f = fitScore(r, fit); return f && f.score > 0 ? [{ r, ...f }] : []; })
    .sort((a, b) => b.score - a.score).slice(0, limit).map(({ r, reasons }) => ({ r, reasons }));
}
