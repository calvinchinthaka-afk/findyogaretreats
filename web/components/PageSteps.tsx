"use client";
import { useState } from "react";
import { F, AirportFinder, ListArea, PhotoField, PhotosEditor, Rows } from "./EditorParts";
import { WriteWithEmily } from "./WriteWithEmily";
import { ACTIVITIES, ATMOSPHERE, BRING, DIETS, DRINKS, FACILITIES, FAQ_IDEAS, GUESTS, INCLUDED_IDEAS, LEVEL_NAMES, MEALS, NOT_INCLUDED_IDEAS, SUITS, SURROUNDINGS, levelsOf, type ProgramDay, type RetreatDetails, type TeamMember } from "@/lib/retreat-details";
import { GOOD_PHOTOS, MIN_PHOTOS } from "@/lib/retreat-form";
import type { RetreatContent, Venue } from "@/lib/types";

const Checks = ({ label, name, all, on }: { label: string; name: string; all: string[]; on?: string[] }) => (
  <div className="fld" role="group" aria-label={label}><span className="lbl">{label}</span><div className="check-grid">{all.map((x) => <label key={x}><input type="checkbox" name={name} value={x} defaultChecked={on?.includes(x)} /> {x}</label>)}</div></div>
);

/** A text box with a character count, and Emily's help where it's useful. */
function Text({ id, label, value, max, aim, rows, placeholder, hint, emily }: { id: string; label: string; value?: string | null; max: number; aim?: number; rows?: number; placeholder?: string; hint?: string; emily?: string }) {
  const [n, setN] = useState((value ?? "").length);
  const props = { id, name: id, maxLength: max, defaultValue: value ?? "", placeholder, "aria-describedby": `${id}-hint` };
  return (
    <div className="fld"><label htmlFor={id}>{label}</label>
      {rows ? <textarea {...props} rows={rows} onInput={(e) => setN(e.currentTarget.value.length)} /> : <input {...props} onInput={(e) => setN(e.currentTarget.value.length)} />}
      <span className="hint" id={`${id}-hint`}>{hint ? `${hint} ` : ""}{aim && n < aim ? `${n} characters. Aim for ${aim} or more.` : `${n} of ${max} characters.`}</span>
      {emily && <WriteWithEmily target={id} field="retreat_description" hint={emily} />}
    </div>
  );
}
const Area = (p: { id: string; label: string; value?: string; placeholder?: string; hint?: string; emily?: string }) => <Text {...p} max={3000} rows={4} />;

/** One box for each day of the retreat. Days that are already written always stay, even if the length changes. */
function Programme({ initial, days, same }: { initial: ProgramDay[]; days: number; same: boolean }) {
  type Day = { title: string; items: string; photo: string };
  const [rows, setRows] = useState<Day[]>(initial.map((p) => ({ title: p.title, items: p.items.join("\n"), photo: p.photo ?? "" })));
  const filled = rows.reduce((n, r, i) => (r.title || r.items || r.photo ? i + 1 : n), 0);
  const count = Math.min(60, Math.max(same ? 1 : days, filled));
  const row = (i: number) => rows[i] ?? { title: "", items: "", photo: "" };
  const set = (i: number, v: Partial<Day>) => setRows((all) => { const next = Array.from({ length: Math.max(all.length, i + 1) }, (_, j) => all[j] ?? { title: "", items: "", photo: "" }); next[i] = { ...next[i], ...v }; return next; });
  return (
    <div className="stack">
      {Array.from({ length: count }, (_, i) => {
        const r = row(i);
        const name = same && i === 0 ? "Every day" : `Day ${i + 1}`;
        return (
          <details key={i} className="day-card" open={i === 0 || undefined}>
            <summary>{name}{r.title && r.title !== name ? `: ${r.title.replace(/^Day \d+\s*[:-]?\s*/i, "")}` : ""}<small>{r.items.trim() ? `${r.items.trim().split("\n").length} on the plan` : "Empty"}</small></summary>
            <div className="stack mt-1">
              <F label="Title"><input name="day_title" maxLength={120} value={r.title} onChange={(e) => set(i, { title: e.target.value })} placeholder={same ? "A day with us" : i === 0 ? "Day 1: Arrive and settle" : `Day ${i + 1}`} /></F>
              <F label="What happens" hint="One thing per line."><textarea name="day_items" rows={5} value={r.items} onChange={(e) => set(i, { items: e.target.value })} placeholder={"7:00 Morning yoga\n9:00 Breakfast\n17:00 Yin class"} /></F>
              {i > 0 && !r.items.trim() && row(i - 1).items.trim() && <button type="button" className="btn btn-outline btn-sm" onClick={() => set(i, { items: row(i - 1).items })}>Copy the day before</button>}
              <input type="hidden" name="day_photo" value={r.photo} />
              <PhotoField label="Photo for this day (optional)" max={1} minPx={800} value={r.photo ? [r.photo] : []} onChange={(v) => set(i, { photo: v[0] ?? "" })} />
            </div>
          </details>
        );
      })}
    </div>
  );
}

export type PageStepsProps = {
  c: RetreatContent; venueId: string | null; priceUrl: string | null; venues: Venue[]; typeLabels: Record<string, string>; savedTeam: TeamMember[]; minDep: number;
  days: string; setDays: (v: string) => void; step: string;
};

/** Everything guests read on the page. All of it is saved together and checked by our team. */
export function PageSteps({ c, venueId, priceUrl, venues, typeLabels, savedTeam, minDep, days, setDays, step }: PageStepsProps) {
  const d: RetreatDetails = c.details ?? {};
  const [same, setSame] = useState(!!d.same_every_day);
  const [country, setCountry] = useState(c.country ?? "");
  const S = (key: string, title: string, intro: string, children: React.ReactNode) => (
    <section key={key} className="wiz-step stack" id={`step-${key}`} data-step={key} hidden={step !== key} aria-labelledby={`h-${key}`}>
      <h2 id={`h-${key}`} tabIndex={-1}>{title}</h2><p className="muted" style={{ margin: 0 }}>{intro}</p>{children}
    </section>
  );
  const guests = d.guests ?? (c.types?.includes("women_only") ? "women" : "everyone");
  const team = (t: TeamMember) => ({ name: t.name, role: t.role, bio: t.bio, photo: t.photo ?? "" });
  return (<>
    {S("basics", "Basics", "What it is and where. You can change any of this later.", <>
      <Text id="title" label="Title" value={c.title} max={120} placeholder="7-Day Jungle Reset: Yoga, Breathwork & Balinese Healing" hint="Say how long, what kind of yoga and where." />
      <Text id="summary" label="One-line summary" value={c.summary} max={300} aim={60} hint="Shown in search and on Google." />
      <div className="form-grid">
        <F label="Venue" hint={<a href="/host/venues">Add or edit venues</a>}><select name="venue_id" defaultValue={venueId ?? ""}><option value="">No venue yet</option>{venues.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></F>
        <F label="Length in days" hint="Count the arrival and leaving days."><input name="days" type="number" inputMode="numeric" min={1} max={60} value={days} onChange={(e) => setDays(e.target.value)} /></F>
        <F label="Town or area"><input id="location" name="location" maxLength={120} defaultValue={c.location ?? ""} placeholder="Ubud, Bali" /></F>
        <F label="Country"><input id="country" name="country" maxLength={80} value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Indonesia" /></F>
      </div>
      <F label="Yoga styles" hint="Separate them with commas."><input id="styles" name="styles" defaultValue={c.styles?.join(", ")} placeholder="Hatha, Yin" /></F>
      <div className="fld" role="group" aria-label="Retreat type"><span className="lbl">Retreat type</span><div className="check-grid">{Object.entries(typeLabels).filter(([k]) => k !== "women_only").map(([k, l]) => <label key={k}><input type="checkbox" name="types" value={k} defaultChecked={c.types?.includes(k)} /> {l}</label>)}</div></div>
      <F label="Languages spoken"><input name="retreat_languages" maxLength={200} defaultValue={d.languages ?? ""} placeholder="English, Portuguese" /></F>
    </>)}

    {S("about", "About and who it suits", "Help the right guests see themselves there.", <>
      <Text id="description" label="Description" value={c.description} max={20000} aim={400} rows={12} emily="a yoga retreat listing" placeholder={"A typical day, the venue, what makes it yours…\n\nLeave a blank line between paragraphs."} hint="No website, email, phone or social handles." />
      <Text id="special" label="What makes it special" value={d.special} max={1500} rows={4} emily="what makes this yoga retreat different" />
      <div className="fld" role="radiogroup" aria-label="Who can come"><span className="lbl">Who can come</span><div className="check-grid">{Object.entries(GUESTS).map(([k, l]) => <label key={k}><input type="radio" name="guests" value={k} defaultChecked={guests === k} /> {l}</label>)}</div></div>
      <div className="fld" role="group" aria-label="Yoga levels"><span className="lbl">Yoga levels</span><div className="check-grid">{Object.entries(LEVEL_NAMES).map(([k, l]) => <label key={k}><input type="checkbox" name="levels" value={k} defaultChecked={levelsOf(c).includes(k)} /> {l}</label>)}</div></div>
      <label className="check"><input type="checkbox" name="no_experience" defaultChecked={!!d.no_experience} /> No yoga experience needed</label>
      <div className="form-grid">
        <F label="Youngest age (optional)"><input name="age_min" type="number" inputMode="numeric" min={0} max={100} defaultValue={d.age_min ?? ""} placeholder="18" /></F>
        <F label="Oldest age (optional)"><input name="age_max" type="number" inputMode="numeric" min={0} max={100} defaultValue={d.age_max ?? ""} /></F>
      </div>
      <Checks label="Good for" name="suits" all={SUITS} on={d.suits} />
      <Checks label="The mood" name="atmosphere" all={ATMOSPHERE} on={d.atmosphere} />
    </>)}

    {S("photos", "Photos", `At least ${MIN_PHOTOS}, and ${GOOD_PHOTOS} or more is better. Show the yoga space, a bedroom, the food, the grounds and a class.`, <>
      <PhotosEditor initial={c.images ?? []} />
      <F label="Video link (optional)" hint="YouTube or Vimeo only."><input name="video_url" type="url" defaultValue={d.video_url ?? ""} placeholder="https://youtu.be/…" /></F>
    </>)}

    {S("included", "What’s included", "Tap an idea to add it, then change the words to fit.", <>
      <ListArea id="inclusions" label="Included in the price" value={c.inclusions ?? []} ideas={INCLUDED_IDEAS} hint="The first three show in search." />
      <ListArea id="not_included" label="Not included" value={d.not_included ?? []} ideas={NOT_INCLUDED_IDEAS} />
      <fieldset className="det-group"><legend>Things guests pay you for there (optional)</legend>
        <p className="small muted" style={{ margin: 0 }}>To sell something with the booking instead, add it under “Extras and rules”.</p>
        <Rows initial={(d.extras ?? []).map((x) => ({ name: x.name, price: x.price, about: x.about ?? "" }))} add="Add another" blank={{ name: "", price: "", about: "" }} render={(r, set) => (<>
          <F label="What"><input name="extra_name" value={r.name} onChange={(e) => set("name", e.target.value)} placeholder="Surf lesson" /></F>
          <F label="Price"><input name="extra_price" value={r.price} onChange={(e) => set("price", e.target.value)} placeholder="£35" /></F>
          <F label="Details"><input name="extra_about" value={r.about} onChange={(e) => set("about", e.target.value)} placeholder="Ask on arrival" /></F>
        </>)} />
      </fieldset>
    </>)}

    {S("programme", "Programme", "What guests will do each day.", <>
      <div className="form-grid">
        <F label="Check-in time"><input name="check_in" maxLength={60} defaultValue={d.check_in ?? ""} placeholder="2:00 PM" /></F>
        <F label="Check-out time"><input name="check_out" maxLength={60} defaultValue={d.check_out ?? ""} placeholder="11:00 AM" /></F>
      </div>
      <Area id="program_intro" label="A typical day" value={d.program_intro} placeholder="Mornings start with tea and a 90-minute Hatha class…" emily="the shape of a typical retreat day" />
      <label className="check"><input type="checkbox" name="same_every_day" checked={same} onChange={(e) => setSame(e.target.checked)} /> Every day follows the same plan</label>
      <Programme initial={d.program ?? []} days={Math.max(1, Math.min(60, Number(days) || 1))} same={same} />
    </>)}

    {S("food", "Food and drink", "Guests with allergies and special diets look here first.", <>
      <Area id="food_about" label="About the food" value={d.food_about} placeholder="Fresh vegetarian meals from our garden…" emily="the food on a yoga retreat" />
      <Checks label="Meals provided" name="meals" all={MEALS} on={d.meals} />
      <Checks label="Drinks included" name="drinks" all={DRINKS} on={d.drinks} />
      <Checks label="Diets you can cook for" name="diets" all={DIETS} on={d.diets} />
      <PhotosEditor initial={d.food_photos ?? []} name="food_photos" label="Food photos" hint="Real photos of the meals you serve. At least 1200 pixels on the longest side." />
    </>)}

    {S("team", "Team", "People book teachers as much as places. Add everyone guests will meet.", <div id="team-editor">
      <Rows initial={(d.team ?? []).map(team)} add="Add a team member" blank={{ name: "", role: "", bio: "", photo: "" }} ideasLabel="From your other retreats:" ideas={savedTeam.map((t) => ({ label: t.name, row: team(t) }))} render={(r, set) => (
        <div className="room-edit"><input type="hidden" name="team_photo" value={r.photo} />
          <div className="form-grid">
            <F label="Name"><input name="team_name" value={r.name} onChange={(e) => set("name", e.target.value)} /></F>
            <F label="Role"><input name="team_role" value={r.role} onChange={(e) => set("role", e.target.value)} placeholder="Yoga teacher" /></F>
          </div>
          <F label="About them"><textarea name="team_bio" value={r.bio} onChange={(e) => set("bio", e.target.value)} placeholder="Training, years of teaching and what their classes are like." /></F>
          <PhotoField label="Their photo" max={1} minPx={400} folder="team" value={r.photo ? [r.photo] : []} onChange={(v) => set("photo", v[0] ?? "")} />
        </div>
      )} />
    </div>)}

    {S("location", "Location", "The area and the venue.", <>
      <Area id="location_about" label="About the area" value={d.location_about} placeholder="A quiet village ten minutes’ walk from the beach…" emily="the area around a retreat venue" />
      <Checks label="Surroundings" name="surroundings" all={SURROUNDINGS} on={d.surroundings} />
      <Checks label="Nearby activities" name="activities" all={ACTIVITIES} on={d.activities} />
      <Checks label="At the venue" name="facilities" all={FACILITIES} on={d.facilities} />
    </>)}

    {S("travel", "Getting there and packing", "Answer the travel questions before guests ask them.", <>
      <Rows initial={(d.airports ?? []).map((a) => ({ code: a.code, name: a.name, time: a.time, transfer: a.transfer ?? "" }))} add="Add an airport by hand" blank={{ code: "", name: "", time: "", transfer: "" }}
        top={(put, rows) => <AirportFinder country={country} onPick={(a) => { if (!rows.some((r) => r.code === a.code)) put({ code: a.code, name: a.name, time: "", transfer: "" }); }} />} render={(r, set) => (<>
          <F label="Code"><input name="ap_code" maxLength={4} value={r.code} onChange={(e) => set("code", e.target.value)} placeholder="FAO" /></F>
          <F label="Airport"><input name="ap_name" value={r.name} onChange={(e) => set("name", e.target.value)} placeholder="Faro Airport" /></F>
          <F label="Time to you"><input name="ap_time" value={r.time} onChange={(e) => set("time", e.target.value)} placeholder="45 minutes by car" /></F>
          <F label="Transfer"><input name="ap_transfer" value={r.transfer} onChange={(e) => set("transfer", e.target.value)} placeholder="Included, or £30 each way" /></F>
        </>)} />
      <Area id="transfers" label="Airport transfers" value={d.transfers} />
      {([["by_air", "By air", d.by_air], ["by_train", "By train", d.by_train], ["by_bus", "By bus", d.by_bus], ["by_taxi", "By taxi", d.by_taxi], ["by_car", "By car and parking", d.by_car]] as const).map(([id, label, value]) => (
        <details key={id} className="day-card" open={!!value || undefined}><summary>{label}</summary><div className="mt-1"><Area id={id} label={label} value={value} /></div></details>
      ))}
      <Area id="visa" label="Visas" value={d.visa} hint="General guidance only. Guests should check official travel advice." />
      <Area id="vaccinations" label="Vaccinations" value={d.vaccinations} hint="Say only what the country officially asks for. Guests should check with a doctor." />
      <div className="fld" role="radiogroup" aria-label="Travel insurance"><span className="lbl">Travel insurance</span><div className="check-grid"><label><input type="radio" name="insurance" value="recommended" defaultChecked={d.insurance !== "required"} /> Recommended</label><label><input type="radio" name="insurance" value="required" defaultChecked={d.insurance === "required"} /> Every guest must have it</label></div></div>
      <Checks label="What to bring" name="what_to_bring" all={BRING} on={d.what_to_bring} />
      <Area id="seasonal" label="Through the year" value={d.seasonal} placeholder="Spring brings wildflowers. August is busy and hot…" emily="what each season is like at the retreat" />
      <Area id="weather" label="Weather" value={d.weather} placeholder="Days around 24°C, cooler evenings…" emily="the weather at the retreat" />
    </>)}

    {S("questions", "Questions guests ask", "Tap a question to add it, then write your answer. Questions without an answer aren’t shown.", <Rows initial={(d.faqs ?? []).map((x) => ({ q: x.q, a: x.a }))} add="Add your own question" blank={{ q: "", a: "" }} ideasLabel="Often asked:" ideas={FAQ_IDEAS.map((q) => ({ label: q, row: { q, a: "" } }))} render={(r, set) => (
      <div className="room-edit">
        <F label="Question"><input name="faq_q" value={r.q} onChange={(e) => set("q", e.target.value)} /></F>
        <F label="Your answer"><textarea name="faq_a" value={r.a} onChange={(e) => set("a", e.target.value)} /></F>
      </div>
    )} />)}

    {S("booking", "How guests book", "These rules are shown to every guest before they pay.", <>
      <div className="fld" role="radiogroup" aria-label="Booking"><span className="lbl">Booking</span><div className="check-grid"><label><input type="radio" name="booking" value="instant" defaultChecked={d.booking !== "request"} /> Guests can book instantly</label><label><input type="radio" name="booking" value="request" defaultChecked={d.booking === "request"} /> Guests contact me first</label></div></div>
      <div className="form-grid">
        <F label="Smallest group you’ll run it for"><input name="min_group" type="number" inputMode="numeric" min={1} max={200} defaultValue={d.min_group ?? ""} /></F>
        <F label="Largest group"><input name="max_group" type="number" inputMode="numeric" min={1} max={200} defaultValue={d.max_group ?? ""} /></F>
        <F label="Cancellation policy" hint={<a href="/cancellation-policies" target="_blank">See what each one means</a>}><select name="cancellation_policy" defaultValue={c.cancellation_policy ?? "moderate"}>
          <option value="flexible">Flexible: full refund 14+ days before</option><option value="moderate">Moderate: full 30+ days, 50% 15–29 days</option><option value="strict">Strict: full refund 60+ days before</option></select></F>
        <F label="The rest of the price" hint={`With “on arrival”, deposits must be at least ${minDep}% of the price.`}><select name="balance_rule" defaultValue={c.balance_rule ?? "30_days_before"}>
          <option value="30_days_before">Paid to us 30 days before (we hold it)</option><option value="on_arrival">Paid to me on arrival</option></select></F>
      </div>
      <F label="Where we can check the price (optional)" hint="Your own page for this retreat, if you have one. Only our team sees it. Your price here shouldn’t be higher."><input name="price_check_url" defaultValue={priceUrl ?? ""} placeholder="https://yoursite.com/this-retreat" /></F>
    </>)}
  </>);
}
