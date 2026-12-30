// Country pages. Everything on them comes from real listings, teachers, guides and questions.
import { REGIONS } from "./places.ts";

export type Country = { slug: string; name: string; region: string; regionName: string };
const REGION_NAMES: [string, string][] = [["europe", "Europe"], ["asia", "Asia and Oceania"], ["americas", "Central and South America"], ["africa", "Africa and the Middle East"]];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "-");

export const COUNTRY_PAGES: Country[] = REGION_NAMES.flatMap(([region, regionName]) => REGIONS[region].map((name) => ({ slug: slug(name), name, region, regionName })));
export const countryBySlug = (s: string) => COUNTRY_PAGES.find((c) => c.slug === s) ?? null;
export const countryByName = (n: string | null | undefined) => COUNTRY_PAGES.find((c) => c.name.toLowerCase() === (n ?? "").trim().toLowerCase()) ?? null;
/** The best page for a country: its own page if we have one, otherwise a search. */
export const countryHref = (name: string) => { const c = countryByName(name); return c ? `/destinations/${c.slug}` : `/search?q=${encodeURIComponent(name)}`; };
/** Official UK travel advice. There is none for the UK itself. */
export const travelAdvice = (c: Country) => (c.slug === "united-kingdom" ? null : `https://www.gov.uk/foreign-travel-advice/${c.slug}`);

/** Other names people use, so "Bali" counts as Indonesia. */
const ALSO: Record<string, string[]> = { indonesia: ["Bali", "Ubud", "Lombok"], "united-kingdom": ["UK", "England", "Scotland", "Wales"], portugal: ["Algarve", "Azores"], morocco: ["Marrakech"], spain: ["Ibiza", "Mallorca", "Andalusia"], greece: ["Corfu", "Crete"], india: ["Rishikesh", "Goa", "Kerala"] };
export const countryWords = (c: Country) => [c.name, ...(ALSO[c.slug] ?? [])];
/** Whole words only: "woman" isn't Oman. */
export const mentions = (c: Country, text: string) => new RegExp(`(?<![\\p{L}])(?:${countryWords(c).join("|")})(?![\\p{L}])`, "iu").test(text);

/** Content pages link countries to a search. On the live site they go to the country's own page. */
export const linkCountries = (html: string) => html.replace(/href="\/search\?q=([^"&#]+)"/g, (all, q: string) => { const c = countryByName(decodeURIComponent(q)); return c ? `href="/destinations/${c.slug}"` : all; });

/** "in the Netherlands", "in Portugal". */
export const theCountry = (name: string) => (/^(United Kingdom|United Arab Emirates|Netherlands|Philippines|Maldives)$/.test(name) ? `the ${name}` : name);
