import { placeQuery, mentions } from "./places.ts";
import "server-only";
import { cache } from "react";
import { admin } from "./supabase/server";
import { isConfigured } from "./env";
import { today } from "./format";
import { canStillBook, priceOn } from "./booking-options.ts";
import { levelsOf, TYPE_LABEL } from "./retreat-details.ts";
import type { Host, Retreat, RetreatDate, RoomOption, Venue } from "./types";
import { choices, feeds, teaches } from "./find.ts";

export interface RetreatWithParts extends Retreat { host: Host; venue: Venue | null; room_options: RoomOption[]; dates: RetreatDate[] }

const SELECT = "*, host:hosts(*), venue:venues(*), room_options:retreat_room_options(*), dates:retreat_dates(*)";

export { TYPE_LABEL };
/** The first seven are always offered in search. The rest appear once a live retreat uses them, so guests never pick an empty one. */
const ALWAYS = ["beginner", "women_only", "meditation_silent", "detox_wellness", "surf_yoga", "luxury", "teacher_training"];
export async function searchTypes(current?: string): Promise<[string, string][]> {
  const { data } = isConfigured.supabase() ? await admin().from("retreats").select("types").eq("status", "live").limit(500) : { data: null };
  const used = new Set([...ALWAYS, ...(data ?? []).flatMap((r) => (r.types ?? []) as string[]), current ?? ""]);
  return Object.entries(TYPE_LABEL).filter(([k]) => used.has(k));
}

/** The yoga styles and food that retreats on the site really offer, for the search lists. */
export async function searchChoices(style?: string, diet?: string): Promise<{ styles: string[]; diets: string[] }> {
  const { data } = isConfigured.supabase() ? await admin().from("retreats").select("styles, diets:details->diets").eq("status", "live").limit(500) : { data: null };
  const all = (data ?? []) as unknown as { styles: string[] | null; diets: string[] | null }[];
  return { styles: choices(all.map((r) => r.styles), style), diets: choices(all.map((r) => r.diets), diet) };
}

export const LENGTHS: Record<string, [string, number, number]> = { short: ["Up to 4 days", 1, 4], week: ["5 to 7 days", 5, 7], long: ["8 to 14 days", 8, 14], month: ["15 days or more", 15, 60] };
export const LEVELS: Record<string, string> = { beginner: "Beginners", intermediate: "Intermediate", advanced: "Advanced" };

function tidy(r: RetreatWithParts, upcomingOnly = true): RetreatWithParts {
  r.room_options = (r.room_options ?? []).filter((o) => o.active).sort((a, b) => a.sort - b.sort);
  const on = today();
  r.dates = (r.dates ?? []).filter((d) => !upcomingOnly || canStillBook(d, r.booking_options, on)).sort((a, b) => a.start_date.localeCompare(b.start_date));
  // Guests see and pay today's price, so every page and the checkout agree.
  if (upcomingOnly) for (const d of r.dates) { const now = priceOn(d, on); if (now !== d.price_pp_pence) { d.full_price_pence = d.price_pp_pence; d.price_pp_pence = now; } }
  return r;
}

/** Guests can see it: live, and the host is verified (or it's a preview sample). */
export const isPublic = (r: Pick<Retreat, "status"> & { host: Pick<Host, "verification_status" | "is_sample"> }) =>
  r.status === "live" && (r.host.verification_status === "verified" || r.host.is_sample);

/** Bookable: public, a real host whose Stripe payouts are set up, with an open date. */
export const isBookable = (r: RetreatWithParts) => isPublic(r) && !r.is_sample && !r.host.is_sample && r.host.payouts_enabled;

export function fromPrice(r: RetreatWithParts): number | null {
  const prices = r.dates.map((d) => d.price_pp_pence);
  return prices.length ? Math.min(...prices) : null;
}

export interface SearchFilters { q?: string; type?: string; month?: string; maxPrice?: number; level?: string; length?: string; sort?: string; ids?: string[]; hostId?: string; country?: string; style?: string; diet?: string }

export async function searchRetreats(f: SearchFilters = {}, limit = 60): Promise<RetreatWithParts[]> {
  if (!isConfigured.supabase()) return [];
  let q = admin().from("retreats").select(SELECT).eq("status", "live").limit(300);
  if (f.ids?.length) q = q.in("id", f.ids);
  if (f.hostId) q = q.eq("host_id", f.hostId);
  if (f.type) q = q.contains("types", [f.type]);
  if (f.country) q = q.eq("country", f.country);
  let words: string[] | undefined;
  if (f.q) {
    const place = placeQuery(f.q);
    if (place.countries) q = q.in("country", place.countries);
    else if (place.terms?.length) words = place.terms, q = q.or(place.terms.map((t) => `title.ilike.%${t}%,location.ilike.%${t}%,country.ilike.%${t}%,summary.ilike.%${t}%`).join(","));
  }
  const { data, error } = await q;
  if (error) { console.error(error); return []; }
  let list = (data as RetreatWithParts[]).filter(isPublic).map((r) => tidy(r));
  if (words) list = list.filter((r) => words!.some((w) => mentions(r, w)));
  if (f.level && f.level !== "all") list = list.filter((r) => levelsOf(r).includes(f.level!));
  if (f.style) list = list.filter((r) => teaches(r, f.style!));
  if (f.diet) list = list.filter((r) => feeds(r, f.diet!));
  // The same date has to suit both the month and the budget.
  if (f.month || f.maxPrice) list = list.filter((r) => r.dates.some((d) => (!f.month || d.start_date.startsWith(f.month)) && (!f.maxPrice || d.price_pp_pence <= f.maxPrice * 100)));
  if (f.length && Object.hasOwn(LENGTHS, f.length)) { const [, lo, hi] = LENGTHS[f.length]; list = list.filter((r) => r.days >= lo && r.days <= hi); }
  if (f.sort === "price") list.sort((a, b) => (fromPrice(a) ?? 1e12) - (fromPrice(b) ?? 1e12));
  else if (f.sort === "soonest") list.sort((a, b) => (a.dates[0]?.start_date ?? "9").localeCompare(b.dates[0]?.start_date ?? "9"));
  else list.sort((a, b) => Number(a.is_sample) - Number(b.is_sample) || (b.published_at ?? "").localeCompare(a.published_at ?? ""));
  return list.slice(0, limit);
}

/** How many retreats guests can see in each country. Remembered for the request. */
export const countryCounts = cache(async (): Promise<Map<string, number>> => {
  const out = new Map<string, number>();
  if (!isConfigured.supabase()) return out;
  const { data } = await admin().from("retreats").select("status, country, host:hosts(verification_status, is_sample)").eq("status", "live").limit(2000);
  for (const r of (data ?? []) as unknown as Parameters<typeof isPublic>[0][] & { country: string | null }[]) if (r.country && isPublic(r)) out.set(r.country, (out.get(r.country) ?? 0) + 1);
  return out;
});

/** Asked for by both the page and its title, so it is remembered for the request. */
export const getRetreatBySlug = cache(async (slug: string): Promise<RetreatWithParts | null> => {
  if (!isConfigured.supabase()) return null;
  const { data } = await admin().from("retreats").select(SELECT).eq("slug", slug).maybeSingle();
  return data ? tidy(data as RetreatWithParts) : null;
});

/** For the host editor and moderators: all dates, including past ones. */
export async function getRetreatById(id: string): Promise<RetreatWithParts | null> {
  const { data } = await admin().from("retreats").select(SELECT).eq("id", id).maybeSingle();
  return data ? tidy(data as RetreatWithParts, false) : null;
}

/** Rooms or beds left, by date and room type. Only room types with a set number are listed. */
export async function roomsLeft(retreatId: string): Promise<Record<string, Record<string, number>>> {
  const { data } = await admin().rpc("rooms_left", { p_retreat: retreatId });
  const out: Record<string, Record<string, number>> = {};
  for (const x of (data ?? []) as { date_id: string; option_id: string; rooms_left: number }[]) (out[x.date_id] ??= {})[x.option_id] = x.rooms_left;
  return out;
}
