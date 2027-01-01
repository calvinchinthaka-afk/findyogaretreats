// Automatic listing review: finds what a moderator would usually ask a host to fix.
// Used to pre-fill the moderator's remarks and shown to the host as a to-do list.
import { healthClaims } from "./health.ts";
import { scanFields } from "./scan.ts";
import type { RetreatContent } from "./types";

export type ReviewItem = { field: string; label: string; note: string; auto?: boolean };

export const REVIEW_FIELDS: [keyof RetreatContent, string][] = [
  ["title", "Title"], ["summary", "Summary"], ["description", "Description"], ["images", "Photos"], ["inclusions", "What’s included"],
  ["location", "Town"], ["country", "Country"], ["days", "Days"], ["level", "Level"], ["styles", "Styles"], ["types", "Retreat type"],
  ["cancellation_policy", "Cancellation policy"],
];
const LABEL = Object.fromEntries(REVIEW_FIELDS) as Record<string, string>;
const KIND: Record<string, string> = { email: "an email address", url: "a website link", phone: "a phone number", social: "a social media handle", bypass: "wording about booking or paying outside FindYogaRetreats", promo: "a promo code" };

export function autoReview(c: Partial<RetreatContent>): ReviewItem[] {
  const out: ReviewItem[] = [];
  const add = (field: string, note: string) => { if (!out.some((x) => x.field === field)) out.push({ field, label: LABEL[field] ?? field, note, auto: true }); };
  for (const f of scanFields({ title: c.title, summary: c.summary, description: c.description, inclusions: c.inclusions })) {
    add(f.field, `Remove ${KIND[f.kind] ?? "contact details"} (“${f.match}”). Guests contact you through FindYogaRetreats messages.`);
  }
  for (const field of ["title", "summary", "description"] as const) {
    const claim = healthClaims(c[field])[0];
    if (claim) add(field, `Remove the health claim (“${claim}”). Say what you do and how it feels, without promising to treat or heal anything.`);
  }
  if (!c.title || c.title.length < 15) add("title", "Make the title clearer: say how long, what kind of yoga and where, e.g. “7-Day Yin & Surf Retreat in Ericeira”.");
  else if (c.title.length > 80) add("title", "Shorten the title to under 80 characters so it fits on search results.");
  if (!c.summary || c.summary.length < 60) add("summary", "Add a one or two sentence summary: who it’s for and what makes it special.");
  if (!c.description || c.description.length < 400) add("description", "Say more in the description (at least 400 characters): what a day looks like, the venue, the food and who it suits.");
  const photos = c.images?.length ?? 0;
  if (photos < 5) add("images", `Add at least 5 real photos of the venue, rooms, shala and food (now ${photos}). No stock photos, logos, watermarks or text on images.`);
  if (!c.inclusions?.length) add("inclusions", "List what’s included: meals, classes per day, transfers, room type and anything extra.");
  if (!c.location) add("location", "Add the town or area so guests can find it on the map.");
  if (!c.styles?.length) add("styles", "Add the yoga styles you teach on this retreat.");
  return out;
}

/** Turn the moderator's form into checklist items. */
export function itemsFromForm(f: FormData): ReviewItem[] {
  return REVIEW_FIELDS.flatMap(([k, label]) => {
    if (!f.get(`fix_${k}`)) return [];
    const note = String(f.get(`note_${k}`) ?? "").trim().slice(0, 600);
    return [{ field: k as string, label, note: note || `Please check the ${label.toLowerCase()}.` }];
  });
}
