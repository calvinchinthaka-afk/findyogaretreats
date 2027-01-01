import { photo, THUMB } from "@/lib/photo.ts";
import { Icon } from "./Icon";
import { MapEmbed } from "./MapEmbed";
import { RetreatCard } from "./RetreatCard";
import type { BookingOptions } from "@/lib/booking-options.ts";
import { money } from "@/lib/format";
import { britishTime } from "@/lib/seo.ts";
import { BEDS, ROOM_KINDS, ELECTRICITY, type RetreatDetails } from "@/lib/retreat-details";
import type { RetreatWithParts } from "@/lib/retreats";
import { roughly } from "@/lib/place-rough.ts";

type R = RetreatWithParts;
const Chips = ({ items }: { items: string[] }) => <div className="chip-list">{items.map((x) => <span key={x}>{x}</span>)}</div>;
const Para = ({ text }: { text?: string }) => (text ? <div className="r-desc">{text.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div> : null);

export function SectionNav({ d, r, hasReviews }: { d: RetreatDetails; r: R; hasReviews: boolean }) {
  const items: [string, string, boolean][] = [
    ["overview", "Overview", true], ["rooms", "Accommodation", r.room_options.length > 0], ["included", "Included", true],
    ["programme", "Programme", !!(d.program?.length || d.program_intro)], ["food", "Food", !!(d.food_about || d.meals?.length || d.drinks?.length || d.diets?.length)],
    ["team", "Team", !!d.team?.length], ["location", "Location", true], ["travel", "Getting there", true], ["host", "Host", true],
    ["reviews", "Reviews", hasReviews], ["faqs", "FAQs", true],
  ];
  return <nav className="r-tabs" aria-label="On this page">{items.filter((x) => x[2]).map(([id, l]) => <a key={id} href={`#${id}`}>{l}</a>)}</nav>;
}

export function Accommodation({ r }: { r: R }) {
  const rooms = r.room_options.filter((o) => o.active);
  if (!rooms.length) return null;
  const base = r.dates.length ? Math.min(...r.dates.map((d) => d.price_pp_pence)) : 0;
  return (
    <section id="rooms">
      <h2>Accommodation</h2>
      {r.venue && <p className="muted" style={{ marginTop: -6 }}>You’ll stay at {r.venue.name}{r.venue.region ? `, ${r.venue.region}` : ""}. Prices are per person and include the whole retreat.</p>}
      <div className="rc-list">
        {rooms.map((o) => (
          <article key={o.id} className="rc-card">
            {(o.photos?.[0] ?? r.images[1] ?? r.images[0]) && <img {...photo(o.photos?.[0] ?? r.images[1] ?? r.images[0], "(max-width: 700px) 92vw, 560px")} alt={o.name} loading="lazy" />}
            <div className="rc-body">
              <p className="eyebrow" style={{ margin: 0 }}>{ROOM_KINDS[o.kind] ?? "Room"}</p>
              <h3>{o.name}</h3>
              <ul className="rc-facts">
                {o.bed && <li><Icon name="home" /> {BEDS[o.bed] ?? o.bed}</li>}
                <li><Icon name="users" /> Sleeps {o.sleeps ?? 1}{o.kind === "shared" || o.kind === "dorm" ? " (shared with other guests)" : ""}</li>
                {o.size_m2 && <li><Icon name="grid" /> {o.size_m2} m²</li>}
              </ul>
              {o.description && <p className="small">{o.description}</p>}
              {o.features?.length > 0 && <Chips items={o.features} />}
              {base > 0 && <p className="rc-price">from <b>{money(base + o.supplement_pence)}</b> per person{o.supplement_pence ? <small> (includes +{money(o.supplement_pence)} for this room)</small> : null}</p>}
              <a className="btn btn-outline btn-sm" href={`#book`} data-room={o.id}>Choose this room</a>
            </div>
          </article>
        ))}
      </div>
      <p className="small muted">Travelling as a couple or with a friend? Choose 2 guests in the booking box to see the rooms you can share.</p>
    </section>
  );
}

export function Included({ r, d }: { r: R; d: RetreatDetails }) {
  return (
    <section id="included">
      <div className="grid-2 incl-grid">
        <div><h2>What’s included</h2>{r.inclusions.length ? <ul className="cred-list">{r.inclusions.map((i) => <li key={i}><Icon name="check" /><span>{i}</span></li>)}</ul> : <p className="muted">Ask the host for the full list.</p>}</div>
        <div><h2>Not included</h2><ul className="cred-list not-incl">{(d.not_included?.length ? d.not_included : ["Flights", "Travel insurance", "Visa fees"]).map((i) => <li key={i}><span className="x" aria-hidden="true">×</span><span>{i}</span></li>)}</ul></div>
      </div>
    </section>
  );
}

/** What makes it special, the mood and who it suits. */
export function Character({ d }: { d: RetreatDetails }) {
  const blocks: [string, string[] | undefined][] = [["The mood", d.atmosphere], ["Good for", d.suits], ["Surroundings", d.surroundings]];
  if (!d.special && !blocks.some(([, x]) => x?.length)) return null;
  return (
    <div className="character">
      {d.special && <><h3>What makes it special</h3><Para text={d.special} /></>}
      {blocks.map(([h, x]) => x?.length ? <div key={h}><h3>{h}</h3><Chips items={x} /></div> : null)}
    </div>
  );
}

export function Extras({ d, options }: { d: RetreatDetails; options?: BookingOptions | null }) {
  const sold = options?.extras ?? [], night = options?.night;
  if (!d.extras?.length && !sold.length && !night) return null;
  return (
    <section id="extras">
      <h2>Optional extras</h2>
      {(sold.length > 0 || night) && <>
        <p className="muted" style={{ marginTop: -6 }}>Add these when you book. They’re paid for with your booking and follow the same refund rules.</p>
        <div className="table-wrap"><table className="data-table"><tbody>
          {night && <tr><td><b>Extra nights</b><br /><small className="muted">Up to {night.max} after the retreat ends</small></td><td style={{ textAlign: "right" }}>{money(night.price_pence)}<br /><small className="muted">per person, per night</small></td></tr>}
          {sold.map((x) => <tr key={x.id}><td><b>{x.name}</b>{x.about && <><br /><small className="muted">{x.about}</small></>}</td><td style={{ textAlign: "right" }}>{money(x.price_pence)}<br /><small className="muted">per {x.per}</small></td></tr>)}
        </tbody></table></div>
      </>}
      {!!d.extras?.length && <p className="muted" style={{ marginTop: sold.length || night ? 18 : -6 }}>{sold.length || night ? "You can also arrange these with the host, and pay them there." : "Not part of the price. You arrange and pay for these with the host."}</p>}
      {!!d.extras?.length && <div className="table-wrap"><table className="data-table"><tbody>{d.extras.map((x) => <tr key={x.name}><td><b>{x.name}</b>{x.about && <><br /><small className="muted">{x.about}</small></>}</td><td style={{ textAlign: "right" }}>{x.price || "Ask the host"}</td></tr>)}</tbody></table></div>}
    </section>
  );
}

export function Programme({ d }: { d: RetreatDetails }) {
  if (!d.program?.length && !d.program_intro) return null;
  return (
    <section id="programme">
      <h2>Programme</h2>
      {(d.check_in || d.check_out) && <p className="small">{d.check_in && <><b>Check-in</b> {britishTime(d.check_in)}</>}{d.check_in && d.check_out && " · "}{d.check_out && <><b>Check-out</b> {britishTime(d.check_out)}</>}</p>}
      <Para text={d.program_intro} />
      {d.program?.length ? (
        <details className="prog" open={d.program.length <= 3}>
          <summary>{d.same_every_day ? "See what each day looks like" : "View the detailed day-by-day programme"}</summary>
          <ol className="prog-days">{d.program.map((day, i) => <li key={i}><h3>{day.title}</h3>{day.photo && <img className="prog-photo" {...photo(day.photo, "(max-width: 700px) 92vw, 420px")} alt={day.title} loading="lazy" />}<ul>{day.items.map((it, j) => <li key={j}>{it}</li>)}</ul></li>)}</ol>
        </details>
      ) : null}
      <p className="small muted">Programmes can change a little with the weather and the group.</p>
    </section>
  );
}

export function Food({ d }: { d: RetreatDetails }) {
  if (!d.food_about && !d.meals?.length && !d.diets?.length && !d.drinks?.length) return null;
  return (
    <section id="food">
      <h2>Food</h2>
      <Para text={d.food_about} />
      {d.food_photos?.length ? <div className="food-photos">{d.food_photos.slice(0, 6).map((u, i) => { const meals = d.food_photo_meals?.[u]?.join(", "); return <figure key={u}><img {...photo(u, "(max-width: 700px) 46vw, 260px")} alt={meals ? `${meals} at the retreat` : `Food at the retreat, photo ${i + 1}`} loading="lazy" />{meals && <figcaption>{meals}</figcaption>}</figure>; })}</div> : null}
      <div className="grid-2 mt-1">
        {d.meals?.length ? <div><h3>Meals provided</h3><Chips items={d.meals} /></div> : null}
        {d.drinks?.length ? <div><h3>Drinks included</h3><Chips items={d.drinks} /></div> : null}
        {d.diets?.length ? <div><h3>Diets catered for</h3><Chips items={d.diets} /></div> : null}
      </div>
      <p className="small muted">Allergies or special diets? Tell the host when you book so they can confirm.</p>
    </section>
  );
}

export function Team({ d }: { d: RetreatDetails }) {
  if (!d.team?.length) return null;
  return (
    <section id="team">
      <h2>Team</h2>
      <div className="team-list">{d.team.map((t) => (
        <div key={t.name} className="team-member">
          {t.photo ? <img {...photo(t.photo, THUMB)} alt={`${t.name}, ${t.role}`} loading="lazy" /> : <span className="team-av" aria-hidden="true">{t.name.charAt(0)}</span>}
          <div><h3>{t.name}</h3><p className="eyebrow" style={{ margin: "0 0 6px" }}>{t.role}</p><p className="small">{t.bio}</p></div>
        </div>
      ))}</div>
    </section>
  );
}

export function Location({ r, d }: { r: R; d: RetreatDetails }) {
  const place = [r.location, r.country].filter(Boolean).join(", ");
  const q = r.venue?.lat && r.venue?.lng ? roughly(r.venue.lat, r.venue.lng) : place;
  return (
    <section id="location">
      <h2>Location</h2>
      <div className="loc-grid">
        <div>
          <Para text={d.location_about ?? `This retreat is in ${place}. Ask the host or Emily about the area.`} />
          {d.activities?.length ? <><h3>Nearby activities</h3><Chips items={d.activities} /></> : null}
          {d.facilities?.length ? <><h3 className="mt-1">Facilities</h3><Chips items={d.facilities} /></> : null}
        </div>
        {q && <MapEmbed query={q} label={place || "the retreat"} />}
      </div>
      <p className="small muted">The map shows the area. The exact address is shared once you’ve booked.</p>
    </section>
  );
}

export function Travel({ r, d }: { r: R; d: RetreatDetails }) {
  const power = r.country ? ELECTRICITY[r.country] : undefined;
  const blocks: [string, string | undefined][] = [["By air", d.by_air], ["Airport transfers", d.transfers], ["By train", d.by_train], ["By bus", d.by_bus], ["By taxi", d.by_taxi], ["By car", d.by_car], ["Visas", d.visa], ["Vaccinations", d.vaccinations]];
  return (
    <section id="travel">
      <h2>Getting there and good to know</h2>
      {d.airports?.length ? (
        <div className="table-wrap"><table className="data-table"><thead><tr><th>Airport</th><th>Journey</th><th>Transfer</th></tr></thead>
          <tbody>{d.airports.map((a) => <tr key={a.code + a.name}><td><b>{a.code}</b> {a.name}</td><td>{a.time}</td><td>{a.transfer ?? "Ask the host"}</td></tr>)}</tbody></table></div>
      ) : null}
      <div className="travel-grid">
        {blocks.filter(([, t]) => t).map(([h, t]) => <div key={h} className="panel"><h3>{h}</h3><Para text={t} /></div>)}
        {d.what_to_bring?.length ? <div className="panel"><h3>What to bring</h3><Chips items={d.what_to_bring} /></div> : null}
        {d.seasonal ? <div className="panel"><h3>Seasons</h3><Para text={d.seasonal} /></div> : null}
        <div className="panel"><h3>Weather</h3>{d.weather ? <Para text={d.weather} /> : <p className="small">Ask Emily what the weather is like in {r.location ?? r.country} for your dates.</p>}</div>
        {power && <div className="panel"><h3>Electricity and plugs</h3><p className="small">Plug type {power.plugs}, {power.volts}. {power.plugs.includes("G") ? "Same plugs as the UK." : "Bring a travel adapter for UK plugs."}</p></div>}
        <div className="panel"><h3>Travel insurance</h3><p className="small">{d.insurance === "required" && <b>The host asks every guest to have travel insurance. </b>}We recommend travel insurance that covers cancellation, medical care and any activities you’ll do, such as surfing or hiking. Buy it when you book so you’re covered if plans change.</p></div>
        <div className="panel"><h3>Travelling responsibly</h3><p className="small">Choose direct flights or the train where you can, bring a refillable bottle, respect local customs and dress codes, and spend money with local businesses. Small things add up.</p></div>
      </div>
      {!d.airports?.length && !blocks.some(([, t]) => t) && <p className="muted">The host hasn’t added travel details yet. Ask them, or ask Emily.</p>}
    </section>
  );
}

const GENERAL_FAQS: [string, string][] = [
  ["Is my money safe?", "You pay FindYogaRetreats, not the host. Stripe holds your payment and we release it to the host on a fixed schedule as the retreat starts."],
  ["What if I need to cancel?", "Every retreat uses one of our three cancellation policies, and the table above shows what you’d get back by date, in pounds. Book 14+ days ahead and you get a 72-hour cooling-off period too."],
  ["Are solo travellers welcome?", "Yes. Many guests travel alone; reviews show whether the writer travelled solo."],
  ["Can I message the host before booking?", "Yes. Use the “Questions” section below. Keep payments on FindYogaRetreats so you’re protected."],
];

export function Faqs({ d }: { d: RetreatDetails }) {
  const all = [...(d.faqs ?? []).map((x) => [x.q, x.a] as [string, string]), ...GENERAL_FAQS];
  return (
    <section id="faqs">
      <h2>Questions people ask</h2>
      <div className="faq-list">{all.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
    </section>
  );
}

export function WhyBook() {
  return (
    <section id="why" className="why-book">
      <h2>Why book with FindYogaRetreats</h2>
      <div className="grid-3">
        <div><h3>Honest prices</h3><p className="small">The full price, deposit and balance date on every retreat. No booking or card fees for guests.</p></div>
        <div><h3>Refunds in plain numbers</h3><p className="small">Three simple cancellation policies, shown in pounds by date before you pay.</p></div>
        <div><h3>Hosts we’ve checked</h3><p className="small">Identity, teaching certificates, insurance and a video walk-through of the venue.</p></div>
      </div>
      <div className="first-time panel mt-2">
        <h3>Booking your first retreat?</h3>
        <ul className="cred-list">
          <li><Icon name="check" /><span>Pick a retreat marked “Beginner friendly” or “All levels”.</span></li>
          <li><Icon name="check" /><span>Read the programme and the rooms, then ask the host anything before you book.</span></li>
          <li><Icon name="check" /><span>Pay a deposit today and the rest later. Book 14+ days ahead for a 72-hour cooling-off period.</span></li>
          <li><Icon name="check" /><span>Not sure? Ask Emily, our digital yogi, or read our <a href="/journal" style={{ textDecoration: "underline" }}>first retreat guides</a>.</span></li>
        </ul>
      </div>
    </section>
  );
}

export function MoreFromHost({ r, others }: { r: R; others: R[] }) {
  if (!others.length) return null;
  return (
    <section id="more">
      <h2>More retreats with {r.host.name}</h2>
      <div className="cards cols-2">{others.slice(0, 4).map((x) => <RetreatCard key={x.id} r={x} />)}</div>
    </section>
  );
}
