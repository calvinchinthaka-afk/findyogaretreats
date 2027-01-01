import { RetreatCard } from "./RetreatCard";
import { landPath, mapGroups, MAP_SIZE, type MapPin } from "@/lib/map.ts";
import type { RetreatWithParts } from "@/lib/retreats";

const LAND = landPath(); // the same for everyone, so drawn once
const anchor = (name: string) => `in-${name.toLowerCase().replace(/[^a-z]+/g, "-")}`;
const few = (n: number) => `${n} retreat${n === 1 ? "" : "s"}`;
const inWords = (names: string[]) => names.join(", ").replace(/, ([^,]+)$/, " and $1");

function Pins({ pins, className }: { pins: MapPin[]; className: string }) {
  return <>{pins.map((p) => <a key={p.names.join()} className={`place-pin ${className}`} style={{ left: `${p.x}%`, top: `${p.y}%` }} href={`#${anchor(p.names[0])}`} aria-label={`${inWords(p.names)}: ${few(p.count)}`} title={`${inWords(p.names)}: ${few(p.count)}`}>{p.count}</a>)}</>;
}

/** Search results on a map of the world. A pin jumps to the retreats there, listed underneath by country. */
export function RetreatMap({ list }: { list: RetreatWithParts[] }) {
  const rows = list.map((r) => ({ r, country: r.country || "Somewhere else", venue: r.venue })), { pins, places } = mapGroups(rows, 14);
  return (
    <>
      <nav className="world-map" aria-label="Retreats on a map">
        <svg viewBox={`0 0 ${MAP_SIZE[0]} ${MAP_SIZE[1]}`} aria-hidden="true" focusable="false"><path d={LAND} /></svg>
        <Pins pins={pins} className="wide" /><Pins pins={mapGroups(rows, 40).pins} className="small" />
      </nav>
      <p className="small muted" style={{ margin: "0 0 24px" }}>Choose a pin to see the retreats there. Pins show the country, not the address. You get the address once you’ve booked.</p>
      {places.map((p) => (
        <section key={p.name} id={anchor(p.name)} className="map-place" aria-label={p.name}>
          <h2>{p.name} <small>{few(p.count)}</small></h2>
          <div className="cards">{rows.filter((x) => x.country === p.name).map(({ r }) => <RetreatCard key={r.id} r={r} compare />)}</div>
        </section>
      ))}
    </>
  );
}
