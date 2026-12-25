"use client";
import { Rows, PhotosEditor } from "./EditorParts";
import { WriteWithEmily } from "./WriteWithEmily";
import { MEALS, DIETS, ACTIVITIES, FACILITIES, BRING, type RetreatDetails } from "@/lib/retreat-details";

const Checks = ({ name, all, on }: { name: string; all: string[]; on?: string[] }) => (
  <div className="check-grid">{all.map((x) => <label key={x}><input type="checkbox" name={name} value={x} defaultChecked={on?.includes(x)} /> {x}</label>)}</div>
);
const Area = ({ id, label, value, placeholder, hint, emily, rows = 4 }: { id: string; label: string; value?: string; placeholder?: string; hint?: string; emily?: string; rows?: number }) => (
  <div className="fld"><label htmlFor={id}>{label}</label><textarea id={id} name={id} rows={rows} defaultValue={value ?? ""} placeholder={placeholder} />
    {emily && <WriteWithEmily target={id} field="retreat_description" hint={emily} />}{hint && <span className="hint">{hint}</span>}</div>
);

/** Everything else on the retreat page. Saved as part of the listing, so our team checks it too. */
export function DetailsEditor({ retreatId, d, userId, action, live }: { retreatId: string; d: RetreatDetails; userId: string; action: (f: FormData) => void; live: boolean }) {
  const programText = (d.program ?? []).map((p) => [`${p.title}:`, ...p.items.map((i) => `- ${i}`)].join("\n")).join("\n\n");
  return (
    <form action={action} className="stack mt-2" id="details">
      <input type="hidden" name="retreat_id" value={retreatId} />
      <div className="panel stack">
        <h2>Retreat page details</h2>
        <p className="small muted" style={{ margin: 0 }}>The more you fill in, the easier it is for guests to say yes. Leave anything that doesn’t apply. Checked by our team with your listing.</p>
        <fieldset className="det-group"><legend>Booking</legend>
          <div className="check-grid"><label><input type="radio" name="booking" value="instant" defaultChecked={d.booking !== "request"} /> Guests can book instantly</label><label><input type="radio" name="booking" value="request" defaultChecked={d.booking === "request"} /> Guests contact me first</label></div>
          <div className="form-grid mt-1">
            <div className="fld"><label htmlFor="min_group">Smallest group you’ll run it for</label><input id="min_group" name="min_group" type="number" min={1} max={200} defaultValue={d.min_group ?? ""} /></div>
            <div className="fld"><label htmlFor="max_group">Largest group</label><input id="max_group" name="max_group" type="number" min={1} max={200} defaultValue={d.max_group ?? ""} /></div>
            <div className="fld"><label htmlFor="retreat_languages">Languages spoken</label><input id="retreat_languages" name="retreat_languages" defaultValue={d.languages ?? ""} placeholder="English, Portuguese" /></div>
            <div className="fld"><label htmlFor="video_url">Video link</label><input id="video_url" name="video_url" type="url" defaultValue={d.video_url ?? ""} placeholder="https://youtu.be/…" /><span className="hint">YouTube or Vimeo only. Other links are ignored.</span></div>
          </div>
        </fieldset>
        <fieldset className="det-group"><legend>Programme</legend>
          <div className="form-grid"><div className="fld"><label htmlFor="check_in">Check-in time</label><input id="check_in" name="check_in" defaultValue={d.check_in ?? ""} placeholder="2:00 PM" /></div>
            <div className="fld"><label htmlFor="check_out">Check-out time</label><input id="check_out" name="check_out" defaultValue={d.check_out ?? ""} placeholder="11:00 AM" /></div></div>
          <Area id="program_intro" label="A typical day" value={d.program_intro} placeholder="Mornings start with tea and a 90-minute Hatha class…" emily="the shape of a typical retreat day" />
          <Area id="program" label="Day-by-day programme" value={programText} rows={10} placeholder={"Day 1: Arrive and settle\n- Welcome tea at 4pm\n- Opening circle\n\nDay 2:\n- 7:00 Morning yoga\n- 9:00 Breakfast"} hint="Start each day with “Day 1:”, then one activity per line." />
        </fieldset>
        <fieldset className="det-group"><legend>What’s not included</legend>
          <Area id="not_included" label="One per line" value={(d.not_included ?? []).join("\n")} placeholder={"Flights\nTravel insurance\nVisa fees\nMassages and treatments"} />
        </fieldset>
        <fieldset className="det-group"><legend>Optional extras</legend>
          <p className="small muted" style={{ margin: 0 }}>Massages, surf lessons, day trips. Guests see the list and pay you there; extras aren’t part of the booking price.</p>
          <Rows initial={(d.extras ?? []).map((x) => ({ name: x.name, price: x.price, about: x.about ?? "" }))} add="Add an extra" blank={{ name: "", price: "", about: "" }} render={(r, set) => (
            <>
              <div className="fld"><label>Extra</label><input name="extra_name" value={r.name} onChange={(e) => set("name", e.target.value)} placeholder="60-minute massage" /></div>
              <div className="fld"><label>Price</label><input name="extra_price" value={r.price} onChange={(e) => set("price", e.target.value)} placeholder="£35" /></div>
              <div className="fld"><label>Details</label><input name="extra_about" value={r.about} onChange={(e) => set("about", e.target.value)} placeholder="Book on arrival" /></div>
            </>
          )} />
        </fieldset>
        <fieldset className="det-group"><legend>Food</legend>
          <Area id="food_about" label="About the food" value={d.food_about} placeholder="Fresh vegetarian meals from our garden…" emily="the food on a yoga retreat" />
          <span className="lbl">Meals provided</span><Checks name="meals" all={MEALS} on={d.meals} />
          <span className="lbl mt-1">Diets catered for</span><Checks name="diets" all={DIETS} on={d.diets} />
          <PhotosEditor initial={d.food_photos ?? []} userId={userId} name="food_photos" label="Food photos" hint="Real photos of the meals you serve." />
        </fieldset>
        <fieldset className="det-group" id="team-editor"><legend>Team</legend>
          <Rows initial={(d.team ?? []).map((t) => ({ name: t.name, role: t.role, bio: t.bio, photo: t.photo ?? "" }))} add="Add a team member" blank={{ name: "", role: "", bio: "", photo: "" }} render={(r, set) => (
            <div className="room-edit">
              <input type="hidden" name="team_photo" value={r.photo} />
              <div className="form-grid"><div className="fld"><label>Name</label><input name="team_name" value={r.name} onChange={(e) => set("name", e.target.value)} /></div>
                <div className="fld"><label>Role</label><input name="team_role" value={r.role} onChange={(e) => set("role", e.target.value)} placeholder="Yoga teacher, chef, massage therapist" /></div></div>
              <div className="fld"><label>About them</label><textarea name="team_bio" value={r.bio} onChange={(e) => set("bio", e.target.value)} /></div>
            </div>
          )} />
        </fieldset>
        <fieldset className="det-group"><legend>Location</legend>
          <Area id="location_about" label="About the area" value={d.location_about} placeholder="A quiet village ten minutes’ walk from the beach…" emily="the area around a retreat venue" />
          <span className="lbl">Nearby activities</span><Checks name="activities" all={ACTIVITIES} on={d.activities} />
          <span className="lbl mt-1">Facilities at the venue</span><Checks name="facilities" all={FACILITIES} on={d.facilities} />
        </fieldset>
        <fieldset className="det-group"><legend>Getting there</legend>
          <span className="lbl">Nearest airports</span>
          <Rows initial={(d.airports ?? []).map((a) => ({ code: a.code, name: a.name, time: a.time, transfer: a.transfer ?? "" }))} add="Add an airport" blank={{ code: "", name: "", time: "", transfer: "" }} render={(r, set) => (
            <>
              <div className="fld"><label>Code</label><input name="ap_code" value={r.code} onChange={(e) => set("code", e.target.value)} placeholder="FAO" style={{ maxWidth: 90 }} /></div>
              <div className="fld"><label>Airport</label><input name="ap_name" value={r.name} onChange={(e) => set("name", e.target.value)} placeholder="Faro Airport" /></div>
              <div className="fld"><label>Time to us</label><input name="ap_time" value={r.time} onChange={(e) => set("time", e.target.value)} placeholder="45 minutes by car" /></div>
              <div className="fld"><label>Transfer</label><input name="ap_transfer" value={r.transfer} onChange={(e) => set("transfer", e.target.value)} placeholder="Included, or £30 each way" /></div>
            </>
          )} />
          <Area id="by_air" label="By air" value={d.by_air} />
          <Area id="transfers" label="Airport transfers" value={d.transfers} />
          <Area id="by_train" label="By train" value={d.by_train} />
          <Area id="by_bus" label="By bus" value={d.by_bus} />
          <Area id="by_car" label="By car and parking" value={d.by_car} />
          <Area id="visa" label="Visas" value={d.visa} hint="General guidance only. Guests should check their government’s travel advice." />
        </fieldset>
        <fieldset className="det-group"><legend>Packing, seasons and weather</legend>
          <span className="lbl">What to bring</span><Checks name="what_to_bring" all={BRING} on={d.what_to_bring} />
          <Area id="seasonal" label="Seasonal information" value={d.seasonal} placeholder="Spring brings wildflowers; August is busy and hot…" emily="what each season is like at the retreat" />
          <Area id="weather" label="Weather" value={d.weather} placeholder="Days around 24°C, cooler evenings…" emily="the weather at the retreat" />
        </fieldset>
        <fieldset className="det-group"><legend>Questions guests ask</legend>
          <Rows initial={(d.faqs ?? []).map((x) => ({ q: x.q, a: x.a }))} add="Add a question" blank={{ q: "", a: "" }} render={(r, set) => (
            <div className="room-edit">
              <div className="fld"><label>Question</label><input name="faq_q" value={r.q} onChange={(e) => set("q", e.target.value)} placeholder="Are solo travellers welcome?" /></div>
              <div className="fld"><label>Answer</label><textarea name="faq_a" value={r.a} onChange={(e) => set("a", e.target.value)} /></div>
            </div>
          )} />
        </fieldset>
        <div className="row">
          <button className="btn btn-outline" type="submit" name="intent" value="save">Save draft</button>
          <button className="btn btn-primary" type="submit" name="intent" value="submit">{live ? "Send changes for review" : "Submit for review"}</button>
        </div>
      </div>
    </form>
  );
}
