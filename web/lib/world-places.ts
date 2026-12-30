// Towns, regions and countries worldwide, read from data/places.txt.gz (GeoNames, CC BY 4.0). Server only.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";

export type Place = { town: string; region: string; country: string; tz: string };

export const flat = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").replace(/[’']/g, "").toLowerCase().replace(/\s+/g, " ").trim();

type Data = { zones: string[]; names: Map<string, string>; countries: string[]; lines: string[]; keys: string[] };
let data: Data | undefined;
function load(): Data {
  if (data) return data;
  const all = gunzipSync(readFileSync(path.join(process.cwd(), "data", "places.txt.gz"))).toString("utf8").split("\n");
  const pairs = all[1].split("\t").map((x) => x.split("=") as [string, string]);
  const lines = all.slice(2);
  // What we match against: ";name;other name". Every name starts after a ";" and every later word after a space.
  const keys = lines.map((l) => { const [name, , , , alt] = l.split("|"); return `;${flat(name).replace(/-/g, " ")}${alt ? `;${alt.replace(/-/g, " ")}` : ""};`; });
  return (data = { zones: all[0].split("\t"), names: new Map(pairs), countries: pairs.map(([, n]) => n), lines, keys });
}
const read = (d: Data, i: number): Place => { const [town, region, cc, z] = d.lines[i].split("|"); return { town, region, country: d.names.get(cc) ?? "", tz: d.zones[Number(z)] }; };

/** Countries whose name (or a word in it) starts with what was typed. */
export function findCountries(q: string, max = 8): string[] {
  const t = flat(q);
  const starts = (n: string) => flat(n).startsWith(t);
  return load().countries.filter((n) => starts(n) || flat(n).includes(` ${t}`)).sort((a, b) => Number(starts(b)) - Number(starts(a))).slice(0, max);
}

/** Exact names first, then names starting with the words, then names containing them; bigger places first in each. "ubud, indonesia" works too. */
export function findPlaces(q: string, country = "", max = 8): Place[] {
  const d = load();
  const [first, ...rest] = q.split(",").map((x) => flat(x).replace(/-/g, " ")).filter(Boolean);
  if (!first || first.length < 2) return [];
  const own = flat(country);
  const groups: Place[][] = [[], [], [], [], [], []];
  for (let i = 0; i < d.keys.length; i++) {
    const k = d.keys[i];
    if (!k.includes(first)) continue;
    const rank = k.includes(`;${first};`) ? 0 : k.startsWith(`;${first}`) ? 1 : k.includes(`;${first}`) || k.includes(` ${first}`) ? 2 : -1;
    if (rank < 0) continue;
    const p = read(d, i);
    const where = `;${flat(p.region)};${flat(p.country)}`;
    if (!rest.every((x) => where.includes(`;${x}`) || where.includes(` ${x}`))) continue;
    // Places in the country already chosen come first, but an exact name elsewhere still beats a half match there.
    const g = groups[rank + (own && flat(p.country) !== own ? 3 : 0)];
    if (g.length < max) g.push(p);
  }
  const [own0, own1, own2, else0, else1, else2] = groups;
  return [...own0, ...else0.slice(0, 2), ...own1, ...own2, ...else0.slice(2), ...else1, ...else2].slice(0, max);
}

/** The time zone for a venue: from its town if we know it, otherwise the country's biggest place. */
export function timeZoneFor(town: string | null, country: string): string | null {
  const c = flat(country);
  const hit = town ? findPlaces(town, country, 20).find((p) => flat(p.country) === c) : undefined;
  if (hit) return hit.tz;
  const d = load();
  const cc = [...d.names].find(([, n]) => flat(n) === c)?.[0];
  const i = cc ? d.lines.findIndex((l) => l.includes(`|${cc}|`)) : -1;
  return i < 0 ? null : read(d, i).tz;
}
