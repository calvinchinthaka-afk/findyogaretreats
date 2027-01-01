// Saved searches: what we keep, how we describe it, and which retreats are new.
import type { SearchFilters } from "./retreats";

export const KEYS = ["q", "type", "month", "max", "level", "length", "style", "food"] as const;
export type SavedQuery = Partial<Record<(typeof KEYS)[number], string>>;
export const MOST_SEARCHES = 10;

/** Keeps only the search boxes that were filled in sensibly. Null when nothing was. */
export function cleanSearch(sp: Record<string, string | undefined>): (SavedQuery & { q: string }) | null {
  const out: Record<string, string> = {};
  for (const k of KEYS) {
    const v = (sp[k] ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!v || v === "all") continue;
    if (k === "max" && !/^\d{2,5}$/.test(v)) continue;
    if (k === "month" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) continue;
    out[k] = v;
  }
  return Object.keys(out).length ? (out as SavedQuery & { q: string }) : null;
}

type Names = { type?: Record<string, string>; level?: Record<string, string>; length?: Record<string, [string, number, number]> };
export function describeSearch(s: SavedQuery, names: Names): string {
  const own = <T,>(o: Record<string, T> | undefined, k: string): T | undefined => (o && Object.hasOwn(o, k) ? o[k] : undefined);
  return [
    s.q, s.type && (own(names.type, s.type) ?? s.type),
    s.month && new Date(`${s.month}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }),
    s.max && `up to £${Number(s.max).toLocaleString("en-GB")}`, s.level && (own(names.level, s.level) ?? s.level).toLowerCase(),
    s.length && (own(names.length, s.length)?.[0] ?? s.length), s.style && `${s.style} yoga`, s.food && `${s.food} food`,
  ].filter(Boolean).join(", ");
}

export const searchHref = (s: SavedQuery): string => `/search?${new URLSearchParams(KEYS.flatMap((k) => (s[k] ? [[k, s[k]!]] : [])))}`;
export const filtersOf = (s: SavedQuery): SearchFilters => ({ q: s.q, type: s.type, month: s.month, maxPrice: s.max ? Number(s.max) : undefined, level: s.level, length: s.length, style: s.style, diet: s.food });

/** Retreats we haven't told this person about. Example retreats are never sent. */
export const freshMatches = <T extends { id: string; is_sample: boolean }>(found: T[], seen: string[]): T[] => found.filter((r) => !r.is_sample && !seen.includes(r.id));
/** A search for a month that has gone by can't find anything again. */
export const isOver = (s: SavedQuery, today: string): boolean => !!s.month && s.month < today.slice(0, 7);
