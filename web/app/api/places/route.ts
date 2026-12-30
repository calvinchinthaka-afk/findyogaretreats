import { NextResponse } from "next/server";
import { findCountries, findPlaces } from "@/lib/world-places.ts";

/** Suggestions for the town and country boxes. Our own list, so nothing typed here goes to another company. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const q = (p.get("q") ?? "").trim().slice(0, 60);
  const body = p.get("kind") === "country"
    ? { countries: findCountries(q), places: [] }
    : q.length < 2 ? { countries: [], places: [] } : { countries: findCountries(q, 2), places: findPlaces(q, (p.get("country") ?? "").slice(0, 60)) };
  return NextResponse.json(body, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=2592000", "X-Robots-Tag": "noindex" } });
}
