import { createHash } from "node:crypto";
import { keepsPhoto } from "./retreat-details.ts";

// The staff picture check, for pictures that go live without a listing review: teacher pages, profiles and rooms.
type Item = { url: string; show: boolean };
type Row = { photo_url?: string | null; media?: { photos?: Item[] } | null; photos?: string[] | null };

/** One ID for each picture, made from its whole address, so a check can't be borrowed by another picture. Shaped like the IDs the activity log uses. */
export function pictureId(url?: string | null): string | null {
  if (!url) return null;
  const h = createHash("sha256").update(url).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/**
 * Stock photos are only for our example pages, so anyone else's are dropped when a page is saved.
 * One that is already on the page stays, and our own example hosts can keep using them.
 */
export function withoutStock<T>(next: T, saved: unknown, example = false): T {
  if (example) return next;
  const before = JSON.stringify(saved ?? null), added = (v: unknown) => typeof v === "string" && v.startsWith("https://images.unsplash.com/") && !before.includes(JSON.stringify(v));
  const walk = (v: unknown): unknown =>
    Array.isArray(v) ? v.filter((x) => !added(x) && !(x && typeof x === "object" && added((x as { url?: unknown }).url))).map(walk)
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, added(x) ? null : walk(x)])) : v;
  return walk(next) as T;
}

/** Our magazine team can use pictures from our own store, including the magazine's, or an example photo. Nothing from another site. */
export const teamPicture = (url: string | null | undefined, store = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""): boolean => !url || keepsPhoto(url, store, ["retreat-photos", "profile-photos", "magazine"]);

/** Every picture a row holds, shown or saved for later. */
export const picturesIn = (row: Row): string[] => [...new Set([row.photo_url, ...(row.media?.photos ?? []).map((x) => x.url), ...(row.photos ?? [])].filter((x): x is string => !!x))];

/** What to save so these pictures are gone from the row. Only the parts that change. */
export function withoutPicture(row: Row, urls: string[]): Row {
  const gone = (u?: string | null) => !!u && urls.includes(u), out: Row = {};
  if (gone(row.photo_url)) out.photo_url = null;
  if (row.media?.photos?.some((x) => gone(x.url))) out.media = { ...row.media, photos: row.media.photos.filter((x) => !gone(x.url)) };
  if (row.photos?.some(gone)) out.photos = row.photos.filter((x) => !gone(x));
  return out;
}
