import "server-only";
import { admin } from "./supabase/server";
import { isConfigured } from "./env";
import { today } from "./format";
import type { Host, Retreat, RetreatDate, Room } from "./types";

export interface RetreatWithParts extends Retreat { host: Host; rooms: Room[]; dates: RetreatDate[] }

const SELECT = "*, host:hosts(*), rooms:retreat_rooms(*), dates:retreat_dates(*)";

function tidy(r: RetreatWithParts): RetreatWithParts {
  r.rooms.sort((a, b) => a.sort - b.sort || a.price - b.price);
  r.dates = r.dates.filter((d) => d.start_date >= today()).sort((a, b) => a.start_date.localeCompare(b.start_date));
  return r;
}

export function fromPrice(r: RetreatWithParts): number | null {
  return r.rooms.length ? Math.min(...r.rooms.map((x) => x.price)) : null;
}

export interface SearchFilters { q?: string; country?: string; style?: string; level?: string; maxPrice?: number; month?: string; sort?: string }

/** Live retreats for search and listings. Only approved retreats from approved hosts. */
export async function searchRetreats(f: SearchFilters = {}, limit = 60): Promise<RetreatWithParts[]> {
  if (!isConfigured.supabase()) return [];
  let q = admin().from("retreats").select(SELECT).eq("status", "approved").limit(200);
  if (f.country) q = q.ilike("country", f.country);
  if (f.level && f.level !== "all") q = q.in("level", [f.level, "all"]);
  if (f.style) q = q.contains("styles", [f.style]);
  if (f.q) {
    const term = f.q.replace(/[%,()]/g, " ").trim();
    if (term) q = q.or(`title.ilike.%${term}%,location.ilike.%${term}%,country.ilike.%${term}%,summary.ilike.%${term}%`);
  }
  const { data, error } = await q;
  if (error) { console.error(error); return []; }
  let list = (data as RetreatWithParts[]).filter((r) => r.host?.status === "approved").map(tidy);
  if (f.maxPrice) list = list.filter((r) => (fromPrice(r) ?? Infinity) <= f.maxPrice! * 100);
  if (f.month) list = list.filter((r) => r.dates.some((d) => d.start_date.startsWith(f.month!)));
  if (f.sort === "price") list.sort((a, b) => (fromPrice(a) ?? 1e12) - (fromPrice(b) ?? 1e12));
  else if (f.sort === "soonest") list.sort((a, b) => (a.dates[0]?.start_date ?? "9").localeCompare(b.dates[0]?.start_date ?? "9"));
  else list.sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""));
  return list.slice(0, limit);
}

export async function getRetreatBySlug(slug: string): Promise<RetreatWithParts | null> {
  if (!isConfigured.supabase()) return null;
  const { data } = await admin().from("retreats").select(SELECT).eq("slug", slug).maybeSingle();
  return data ? tidy(data as RetreatWithParts) : null;
}

export async function getRetreatById(id: string): Promise<RetreatWithParts | null> {
  const { data } = await admin().from("retreats").select(SELECT).eq("id", id).maybeSingle();
  if (!data) return null;
  const r = data as RetreatWithParts;
  r.rooms.sort((a, b) => a.sort - b.sort);
  r.dates.sort((a, b) => a.start_date.localeCompare(b.start_date));
  return r;
}

export async function spacesLeft(dateIds: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  await Promise.all(dateIds.map(async (id) => {
    const { data } = await admin().rpc("spaces_left", { p_date: id });
    out[id] = typeof data === "number" ? data : 0;
  }));
  return out;
}
