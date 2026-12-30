import "server-only";
import { readContent } from "./content";
import { linkCountries, countryByName } from "./destinations.ts";
import { countryCounts } from "./retreats";

/** The photos on the destinations page, by place, so country pages use the same ones. */
const tiles = (() => {
  const out = new Map<string, { src: string; alt: string }>();
  for (const m of (readContent("destinations")?.html ?? "").matchAll(/<a class="country"[^>]*>\s*<img[^>]*?\ssrc="([^"]+)"[^>]*?\salt="([^"]*)"[^>]*>\s*<div><strong>([^<]+)<\/strong>/g)) out.set(m[3].trim().toLowerCase(), { src: m[1].replace(/&amp;/g, "&"), alt: m[2] });
  return out;
})();
export const tileFor = (country: string) => tiles.get(country.toLowerCase()) ?? (country === "Indonesia" ? tiles.get("bali") : undefined) ?? null;

/** The destinations page with links to country pages and how many retreats each one has today. */
export async function liveDestinations(html: string): Promise<string> {
  const counts = await countryCounts();
  return linkCountries(html).replace(/<div><strong>([^<]+)<\/strong>/g, (all, name: string) => {
    const n = countryByName(name) ? counts.get(name) : undefined;
    return n ? `${all}<small>${n} retreat${n === 1 ? "" : "s"}</small>` : all;
  });
}
