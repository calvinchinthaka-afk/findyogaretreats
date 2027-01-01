// The host's "Your page" form (listing and details together), read the same way in the browser and on the server.
import { detailsFromForm, detailsText, isPhotoUrl, LEVEL_NAMES, TYPE_LABEL } from "./retreat-details.ts";
import { scanFields } from "./scan.ts";
import { healthClaims } from "./health.ts";
import type { RetreatContent } from "./types.ts";

export const TYPES = Object.keys(TYPE_LABEL);
export const MIN_PHOTOS = 5, GOOD_PHOTOS = 10, MAX_PHOTOS = 24;

const list = (f: FormData, k: string, split: RegExp, max = 30) => String(f.get(k) ?? "").split(split).map((x) => x.trim().slice(0, 300)).filter(Boolean).slice(0, max);
const txt = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], other: T) => (allowed.includes(v as T) ? (v as T) : other);

export function contentFromForm(f: FormData): RetreatContent {
  const details = detailsFromForm(f);
  const levels = details.levels ?? [];
  const types = f.getAll("types").map(String).filter((t) => TYPES.includes(t) && t !== "women_only");
  if (details.guests === "women") types.push("women_only");
  return {
    title: txt(f, "title", 120), summary: txt(f, "summary", 300) || null, description: txt(f, "description", 20000) || null,
    country: txt(f, "country", 80) || null, location: txt(f, "location", 120) || null,
    // Search and cards use one level: all three count as "all", otherwise the gentlest one chosen.
    level: !levels.length || levels.length === Object.keys(LEVEL_NAMES).length ? "all" : levels[0],
    days: Math.max(1, Math.min(60, Math.round(Number(f.get("days"))) || 1)),
    cancellation_policy: oneOf(f.get("cancellation_policy"), ["flexible", "moderate", "strict"] as const, "moderate"),
    balance_rule: oneOf(f.get("balance_rule"), ["30_days_before", "on_arrival"] as const, "30_days_before"),
    styles: list(f, "styles", /\n|,/), inclusions: list(f, "inclusions", /\n/), types,
    images: f.getAll("images").map(String).filter(isPhotoUrl).slice(0, MAX_PHOTOS),
    details,
  };
}

export type Problem = { step: string; field: string; text: string };

/** What must be there before we can check a listing. The same list is shown in the form and enforced on the server. */
export function submitProblems(c: RetreatContent): Problem[] {
  const out: Problem[] = [];
  const need = (ok: boolean, step: string, field: string, text: string) => { if (!ok) out.push({ step, field, text }); };
  need(c.title.length >= 5, "basics", "title", "Add a title");
  need(!!c.country, "basics", "country", "Add the country");
  need(!!c.location, "basics", "location", "Add the town or area");
  need((c.description ?? "").length >= 100, "about", "description", "Write a description of at least 100 characters");
  need(c.images.length >= MIN_PHOTOS, "photos", "photos-images", `Add at least ${MIN_PHOTOS} photos (you have ${c.images.length})`);
  need(c.inclusions.length > 0, "included", "inclusions", "List what’s included");
  return out;
}

/** What a moderator should look at in the words: contact details, links and health claims. */
export function scanContent(c: RetreatContent): { field: string; kind: string; match: string }[] {
  const words = { title: c.title, summary: c.summary, description: c.description, inclusions: c.inclusions, location: c.location, styles: c.styles, details: detailsText(c.details ?? {}) };
  return [...scanFields(words), ...Object.entries(words).flatMap(([field, x]) => healthClaims(Array.isArray(x) ? x.join("\n") : x).map((match) => ({ field, kind: "health", match })))];
}

/** Guests have seen this retreat (or can now), so edits wait for our team instead of changing the page. */
export const isPublished = (r: { status: string; published_version_id: string | null }): boolean => !!r.published_version_id || r.status === "live";
