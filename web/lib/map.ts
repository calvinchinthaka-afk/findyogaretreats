// The map on the search page. Drawn here, so it loads at once and no map company sees who is looking.
import { roughly } from "./place-rough.ts";

const WEST = -130, EAST = 180, NORTH = 66, SOUTH = -48, STEP = 2;
export const MAP_SIZE = [EAST - WEST, NORTH - SOUTH] as const;
/** Land as rows of dots, north to south. In each row the numbers are: gap, land, gap, land… Drawn by hand, so it's a sketch of the world rather than a survey. */
const LAND = "0 22 4 7 6 7 7 5 12 6 1 6 2 70|0 20 11 1 7 5 24 6 1 78|0 18 8 3 13 2 23 7 2 69 1 5|0 17 9 6 36 5 3 59 9 2|0 20 6 8 28 2 5 1 1 2 3 58 9 3|0 23 2 10 25 1 2 1 5 1 4 58 10 3|0 37 23 2 1 2 3 67 8 1|0 35 27 3 1 69|2 30 31 72|2 31 30 71|3 30 31 16 1 1 2 4 3 42|2 27 31 6 4 2 1 6 5 4 3 39 5 2|3 26 31 6 6 2 1 4 1 9 3 38 5 1|3 24 33 4 8 1 2 1 2 11 2 32 4 1 6 1|4 23 33 4 4 2 2 1 5 46 4 1 4 2|4 22 35 9 12 42 7 3|6 20 35 10 11 43 5 2|6 1 1 16 36 65|7 1 1 9 5 2 34 30 2 35|10 6 7 1 34 31 2 33|9 1 1 5 42 36 4 26|11 5 41 26 1 10 5 23 2 1|12 5 3 1 4 2 30 27 1 9 7 7 3 8|13 4 2 2 6 3 26 28 1 8 8 6 4 6|15 6 36 27 2 6 9 5 6 6 7 1|18 5 33 28 2 3 12 4 8 5 7 1|21 2 34 29 16 3 9 5 7 1|21 2 5 4 25 33 12 2 13 1 8 1|23 1 1 1 1 8 23 32 13 1 10 1 2 1 8 2|26 9 24 30 15 1 9 1 11 1|26 12 23 1 2 25 26 1 6 2|25 14 30 18 26 1 1 1 5 3|25 15 30 17 27 1 5 4 2 1|24 17 28 16 29 2 4 3 1 2|25 19 26 15 31 1 3 3 2 1 5 1 2 2|24 22 24 14 40 1 7 5|25 22 24 14 33 4 11 6|25 22 24 13 39 4 11 1|26 20 26 13|26 19 26 14 44 4 2 1|27 18 26 14 3 2 37 6 3 1|28 17 25 14 3 2 37 8 1 2|29 16 26 12 4 3 35 13|29 15 27 11 4 3 33 17|30 14 28 11 4 2 33 18|29 12 31 10 39 20|29 12 32 8 41 20|29 11 33 7 42 19|29 11 34 6 43 19|28 10 36 4 45 5 3 10|29 7 98 7 10 1|28 8 98 6 11 2|28 6 118 2|28 4 105 2|28 4 106 1 11 2|27 5 116 2|27 4";

/** One SVG path with a dot for each bit of land. */
export function landPath(): string {
  let d = "";
  LAND.split("|").forEach((row, r) => {
    let at = 0;
    row.split(" ").filter(Boolean).map(Number).forEach((n, i) => {
      if (i % 2) for (let k = at; k < at + n; k++) d += `M${k * STEP + STEP / 2 + (r % 2 ? STEP / 2 : 0)} ${r * STEP + STEP / 2}h0`;
      at += n;
    });
  });
  return d;
}

/** Where a position falls on the map, as a percentage across and down. */
export const placeOn = (lat: number, lng: number) => ({ x: ((lng - WEST) / (EAST - WEST)) * 100, y: ((NORTH - lat) / (NORTH - SOUTH)) * 100 });

/** Roughly the middle of the part of each country people visit, for venues without a position of their own. */
export const CENTRES: Record<string, [lat: number, lng: number]> = {
  Albania: [41, 20], Austria: [47.3, 13], Belgium: [50.7, 4.5], Bulgaria: [42.7, 25], Croatia: [44, 16], Cyprus: [35, 33], "Czech Republic": [49.8, 15.5], Denmark: [56, 9.5], Estonia: [58.7, 25.5], Finland: [62, 26], France: [46, 2.5], Germany: [51, 10], Greece: [38.5, 23], Hungary: [47, 19.5], Iceland: [65, -19], Ireland: [53.2, -8], Italy: [42.8, 12.5], Latvia: [57, 25], Lithuania: [55.3, 24], Malta: [35.9, 14.4], Montenegro: [42.7, 19.2], Netherlands: [52.2, 5.5], Norway: [61, 9], Poland: [52, 19], Portugal: [39.5, -8], Romania: [45.8, 25], Slovenia: [46.1, 14.8], Spain: [40, -3.5], Sweden: [61, 15], Switzerland: [46.8, 8.2], Turkey: [38.5, 33], "United Kingdom": [53, -1.8],
  Australia: [-28, 148], Bhutan: [27.5, 90.4], Cambodia: [12.6, 105], China: [33, 108], Fiji: [-17.8, 178], India: [18, 77], Indonesia: [-8.4, 115.2], Japan: [36, 138.5], Laos: [19.5, 102.3], Malaysia: [4, 102], Maldives: [3.5, 73.3], Nepal: [28.2, 84], "New Zealand": [-41, 174], Philippines: [12, 122.5], Singapore: [1.4, 103.8], "Sri Lanka": [7.5, 80.7], Taiwan: [23.7, 121], Thailand: [13.5, 100.8], Vietnam: [15, 108],
  Argentina: [-34, -64], Barbados: [13.2, -59.5], Belize: [17.2, -88.6], Bolivia: [-17, -65], Brazil: [-13, -42], Canada: [50, -110], Chile: [-33, -71], Colombia: [5, -74], "Costa Rica": [9.9, -84.5], Cuba: [21.8, -79], "Dominican Republic": [18.9, -70.3], Ecuador: [-1.3, -78.8], Guatemala: [14.8, -90.8], Jamaica: [18.1, -77.3], Mexico: [20.5, -99], Nicaragua: [12.3, -85.8], Panama: [8.6, -80.3], Peru: [-12, -74], "Puerto Rico": [18.2, -66.4], "United States": [38, -100], USA: [38, -100], Uruguay: [-33.5, -56],
  Egypt: [27, 31.5], Israel: [31.5, 35], Jordan: [31, 36], Kenya: [-1, 38], Mauritius: [-20.3, 57.6], Morocco: [31.5, -8], Namibia: [-22, 17], Oman: [21.5, 57], Rwanda: [-2, 30], Senegal: [14.5, -16], Seychelles: [-4.7, 55.5], "South Africa": [-32, 22], Tanzania: [-6, 37], Tunisia: [34.5, 9.5], Uganda: [1, 32.5], "United Arab Emirates": [24.5, 54.5], Zambia: [-14, 27], Zimbabwe: [-19, 29.5],
};

export interface MapPin { x: number; y: number; count: number; names: string[] }
export interface MapPlace { name: string; count: number }
type Row = { country: string; venue: { lat: number | null; lng: number | null } | null };

const real = (v: Row["venue"]) => !!v && Number.isFinite(v.lat) && Number.isFinite(v.lng) && Math.abs(v.lat!) <= 90 && Math.abs(v.lng!) <= 180 && !(v.lat === 0 && v.lng === 0);

/** One pin for each country, or one for a few when they'd sit on top of each other. `gap` is the least space between pins, in degrees. */
export function mapGroups(list: Row[], gap: number): { pins: MapPin[]; places: MapPlace[] } {
  const by = new Map<string, Row[]>();
  for (const r of list) by.set(r.country, [...(by.get(r.country) ?? []), r]);
  const spots = [...by].map(([name, rows]) => {
    const own = rows.filter((r) => real(r.venue)).map((r) => roughly(r.venue!.lat!, r.venue!.lng!).split(",").map(Number));
    const at = own.length ? [0, 1].map((i) => own.reduce((s, p) => s + p[i], 0) / own.length) : CENTRES[name];
    return { name, count: rows.length, at };
  }).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const groups: { at: number[]; in: typeof spots }[] = [];
  for (const s of spots) {
    if (!s.at) continue;
    const near = groups.find((g) => Math.hypot(g.at[0] - s.at![0], g.at[1] - s.at![1]) < gap);
    if (near) near.in.push(s); else groups.push({ at: s.at, in: [s] });
  }
  const total = (g: (typeof groups)[number]) => g.in.reduce((n, s) => n + s.count, 0);
  groups.sort((a, b) => total(b) - total(a));
  return {
    pins: groups.map((g) => ({ ...placeOn(g.at[0], g.at[1]), count: total(g), names: g.in.map((s) => s.name) })),
    places: [...groups.flatMap((g) => g.in), ...spots.filter((s) => !s.at)].map(({ name, count }) => ({ name, count })),
  };
}
