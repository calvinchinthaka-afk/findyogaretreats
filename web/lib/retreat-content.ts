import type { RetreatContent } from "./types";

const KEYS = ["title", "summary", "description", "country", "location", "types", "styles", "level", "days", "images", "inclusions",
  "cancellation_policy", "balance_rule", "details"] as const satisfies readonly (keyof RetreatContent)[];

/** Only the moderated parts of a retreat, so a version never carries review notes, status or ids. */
export function contentOf(r: Partial<RetreatContent>): RetreatContent {
  return Object.fromEntries(KEYS.filter((k) => r[k] !== undefined).map((k) => [k, r[k]])) as unknown as RetreatContent;
}
