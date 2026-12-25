import { PhotosEditor, DatesEditor, RoomOptionsEditor } from "./EditorParts";
import { saveListing, saveDates, saveRoomOptions, saveDetails, archiveRetreat } from "@/app/actions/host";
import { DetailsEditor } from "./DetailsEditor";
import { TYPE_LABEL, type RetreatWithParts } from "@/lib/retreats";
import type { RetreatContent, Venue } from "@/lib/types";
import { env } from "@/lib/env";

/** Three separate saves: the listing (moderated), dates & prices and room choices (live at once). */
export function RetreatEditor({ r, content, userId, venues, booked }: {
  r?: RetreatWithParts; content?: RetreatContent; userId: string; venues: Venue[]; booked?: Record<string, number>;
}) {
  const c = content ?? r;
  const minDep = Math.round((env.rates.commission + 0.03) * 100);
  return (
    <>
      <form action={saveListing} className="stack">
        <input type="hidden" name="id" value={r?.id ?? ""} />
        <div className="panel stack">
          <h2>Listing</h2>
          <p className="small muted" style={{ margin: 0 }}>Our team checks every change to the listing (usually within 24 hours). While it’s checked, guests keep seeing the last approved version.</p>
          <div className="fld"><label htmlFor="title">Title</label><input id="title" name="title" required minLength={5} maxLength={120} defaultValue={c?.title ?? ""} placeholder="7-Day Jungle Reset: Yoga, Breathwork & Balinese Healing" /></div>
          <div className="fld"><label htmlFor="summary">One-line summary</label><input id="summary" name="summary" maxLength={300} defaultValue={c?.summary ?? ""} /></div>
          <div className="form-grid">
            <div className="fld"><label htmlFor="venue">Venue</label><select id="venue" name="venue_id" defaultValue={r?.venue_id ?? venues[0]?.id ?? ""}><option value="">No venue yet</option>{venues.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select><span className="hint"><a href="/host/venues">Add or edit venues</a></span></div>
            <div className="fld"><label htmlFor="days">Length (days)</label><input id="days" name="days" type="number" min={1} max={60} defaultValue={c?.days ?? 7} /></div>
            <div className="fld"><label htmlFor="location">Town or area</label><input id="location" name="location" defaultValue={c?.location ?? ""} placeholder="Ubud, Bali" /></div>
            <div className="fld"><label htmlFor="country">Country</label><input id="country" name="country" defaultValue={c?.country ?? ""} placeholder="Indonesia" /></div>
            <div className="fld"><label htmlFor="level">Level</label><select id="level" name="level" defaultValue={c?.level ?? "all"}><option value="all">All levels</option><option value="beginner">Beginners</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></div>
            <div className="fld"><label htmlFor="styles">Yoga styles</label><input id="styles" name="styles" defaultValue={c?.styles.join(", ")} placeholder="Hatha, Yin" /></div>
          </div>
          <div className="fld"><span className="lbl">Retreat type</span><div className="check-grid">{Object.entries(TYPE_LABEL).map(([k, l]) => <label key={k}><input type="checkbox" name="types" value={k} defaultChecked={c?.types.includes(k)} /> {l}</label>)}</div></div>
          <div className="fld"><label htmlFor="description">Description</label><textarea id="description" name="description" style={{ minHeight: 260 }} defaultValue={c?.description ?? ""} placeholder={"A typical day, who it suits, food, rooms, getting there…\n\nLeave a blank line between paragraphs. No website, email, phone or social handles."} /></div>
          <div className="fld"><label htmlFor="inclusions">What’s included</label><textarea id="inclusions" name="inclusions" defaultValue={c?.inclusions.join("\n")} placeholder={"6 nights’ accommodation\n3 plant-based meals a day\nAirport pickup"} /><span className="hint">One per line. The first three show in search.</span></div>
          <div className="form-grid">
            <div className="fld"><label htmlFor="pol">Cancellation policy</label><select id="pol" name="cancellation_policy" defaultValue={c?.cancellation_policy ?? "moderate"}>
              <option value="flexible">Flexible: full refund 14+ days before</option><option value="moderate">Moderate: full 30+ days, 50% 15–29 days</option><option value="strict">Strict: full refund 60+ days before</option></select><span className="hint">Fixed policies only, so guests learn them once. <a href="/cancellation-policies">Details</a></span></div>
            <div className="fld"><label htmlFor="bal">The rest of the price</label><select id="bal" name="balance_rule" defaultValue={c?.balance_rule ?? "30_days_before"}>
              <option value="30_days_before">Paid to us 30 days before (we hold it)</option><option value="on_arrival">Paid to me on arrival</option></select><span className="hint">With “on arrival”, deposits must be at least {minDep}% of the price.</span></div>
          </div>
          <div id="photos-images"><PhotosEditor initial={c?.images ?? []} userId={userId} /></div>
          <div className="fld"><label htmlFor="price_check_url">Where we can check the price</label><input id="price_check_url" name="price_check_url" defaultValue={r?.price_check_url ?? ""} placeholder="https://yoursite.com/this-retreat" /><span className="hint">Your own page for this retreat, if you have one. Only our team sees it. Your price here shouldn’t be higher.</span></div>
          <div className="row">
            <button className="btn btn-outline" type="submit" name="intent" value="save">Save draft</button>
            <button className="btn btn-primary" type="submit" name="intent" value="submit">{r?.published_version_id ? "Send changes for review" : "Submit for review"}</button>
          </div>
        </div>
      </form>

      {r && (
        <form action={saveRoomOptions} className="panel stack mt-2" id="rooms">
          <input type="hidden" name="retreat_id" value={r.id} />
          <h2>Room choices</h2>
          <p className="small muted" style={{ margin: 0 }}>Add every kind of room you offer, like a hotel page: shared, private double or twin, triples, dorms, villas. Guests see which rooms fit their group. Changes go live straight away.</p>
          <RoomOptionsEditor userId={userId} initial={r.room_options.filter((o) => o.active).map((o) => ({ id: o.id, name: o.name, supplement: String(o.supplement_pence / 100), desc: o.description ?? "", kind: o.kind ?? "shared", bed: o.bed ?? "", sleeps: String(o.sleeps ?? 1), size: o.size_m2 ? String(o.size_m2) : "", features: (o.features ?? []).join("|"), photos: (o.photos ?? []).join("|") }))} />
          <button className="btn btn-dark" type="submit" style={{ justifySelf: "start" }}>Save room choices</button>
        </form>
      )}

      {r && <DetailsEditor retreatId={r.id} d={(c as RetreatContent | undefined)?.details ?? (r as unknown as { details?: RetreatContent["details"] }).details ?? {}} userId={userId} action={saveDetails} live={!!r.published_version_id} />}

      {r && (
        <form action={saveDates} className="panel stack mt-2" id="dates">
          <input type="hidden" name="retreat_id" value={r.id} />
          <h2>Dates and prices</h2>
          <p className="small muted" style={{ margin: 0 }}>Prices per person in pounds. Changes go live straight away and apply to new bookings only. Followers are emailed about new dates.</p>
          <DatesEditor days={c?.days ?? 7} initial={r.dates.map((d) => ({ id: d.id, start: d.start_date, end: d.end_date, capacity: String(d.capacity), price: String(d.price_pp_pence / 100), deposit: String(d.deposit_pp_pence / 100), status: d.status, booked: String(booked?.[d.id] ?? 0) }))} />
          <button className="btn btn-dark" type="submit" style={{ justifySelf: "start" }}>Save dates</button>
        </form>
      )}

      {r && r.status !== "archived" && (
        <form action={archiveRetreat} className="mt-2"><input type="hidden" name="id" value={r.id} /><button className="link-btn small" type="submit">Archive this retreat (hide it from guests)</button></form>
      )}
    </>
  );
}
