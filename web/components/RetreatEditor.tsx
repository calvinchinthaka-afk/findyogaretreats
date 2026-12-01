import { RoomsEditor, DatesEditor, PhotosEditor } from "./EditorParts";
import { saveRetreat, archiveRetreat } from "@/app/actions/host";
import type { RetreatWithParts } from "@/lib/retreats";

export function RetreatEditor({ r, userId }: { r?: RetreatWithParts; userId: string }) {
  const v = <K extends keyof RetreatWithParts>(k: K, d: string | number = "") => (r?.[k] as string | number | undefined) ?? d;
  return (
    <>
    <form action={saveRetreat} className="stack">
      <input type="hidden" name="id" value={r?.id ?? ""} />
      <div className="panel stack">
        <h2>The basics</h2>
        <div className="fld"><label htmlFor="title">Title</label><input id="title" name="title" required minLength={5} maxLength={120} defaultValue={v("title")} placeholder="7-Day Jungle Reset: Yoga, Breathwork & Balinese Healing" /></div>
        <div className="fld"><label htmlFor="summary">One-line summary</label><input id="summary" name="summary" maxLength={300} defaultValue={v("summary")} placeholder="Gentle yoga and rest in the rice fields near Ubud. Beginners welcome." /></div>
        <div className="form-grid">
          <div className="fld"><label htmlFor="location">Town or area</label><input id="location" name="location" defaultValue={v("location")} placeholder="Ubud, Bali" /></div>
          <div className="fld"><label htmlFor="country">Country</label><input id="country" name="country" defaultValue={v("country")} placeholder="Indonesia" /></div>
          <div className="fld"><label htmlFor="days">Length (days)</label><input id="days" name="days" type="number" min={1} max={60} defaultValue={v("days", 7)} /></div>
          <div className="fld"><label htmlFor="level">Level</label>
            <select id="level" name="level" defaultValue={v("level", "all")}><option value="all">All levels</option><option value="beginner">Beginners</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></div>
          <div className="fld full"><label htmlFor="styles">Yoga styles</label><input id="styles" name="styles" defaultValue={r?.styles.join(", ")} placeholder="Hatha, Yin, Vinyasa" /><span className="hint">Separate with commas.</span></div>
        </div>
        <div className="fld"><label htmlFor="description">Full description</label><textarea id="description" name="description" style={{ minHeight: 260 }} defaultValue={v("description")} placeholder={"What a day looks like, who it’s for, food, rooms, getting there…\n\nLeave a blank line between paragraphs."} /></div>
        <div className="fld"><label htmlFor="includes">What’s included</label><textarea id="includes" name="includes" defaultValue={r?.includes.join("\n")} placeholder={"6 nights’ accommodation\n3 plant-based meals a day\nAirport pickup"} /><span className="hint">One per line. The first three show on search results.</span></div>
      </div>

      <div className="panel stack"><h2>Photos</h2><PhotosEditor initial={r?.images ?? []} userId={userId} /></div>

      <div className="panel stack"><h2>Rooms and prices</h2><p className="muted" style={{ margin: 0 }}>Prices are per person and include everything listed above.</p>
        <div className="fld" style={{ maxWidth: 220 }}><label htmlFor="currency">Currency</label><select id="currency" name="currency" defaultValue={v("currency", "gbp")}><option value="gbp">GBP £</option><option value="eur">EUR €</option><option value="usd">USD $</option></select></div>
        <RoomsEditor initial={(r?.rooms ?? []).map((x) => ({ id: x.id, name: x.name, price: String(x.price / 100), description: x.description ?? "" }))} />
      </div>

      <div className="panel stack"><h2>Dates</h2><DatesEditor days={Number(v("days", 7))} initial={(r?.dates ?? []).map((d) => ({ id: d.id, start: d.start_date, end: d.end_date, spaces: String(d.spaces) }))} /></div>

      <div className="panel stack">
        <h2>Booking and cancellation</h2>
        <div className="form-grid">
          <div className="fld"><label htmlFor="booking_mode">How guests book</label>
            <select id="booking_mode" name="booking_mode" defaultValue={v("booking_mode", "instant")}><option value="instant">Instant booking</option><option value="request">Request to book (I accept each booking)</option></select></div>
          <div className="fld"><label htmlFor="deposit_percent">Deposit</label>
            <select id="deposit_percent" name="deposit_percent" defaultValue={v("deposit_percent", 20)}>{[10, 15, 20, 25, 30, 40, 50, 100].map((n) => <option key={n} value={n}>{n === 100 ? "Pay in full" : `${n}%`}</option>)}</select></div>
          <div className="fld"><label htmlFor="balance_due_days">Balance due (days before start)</label><input id="balance_due_days" name="balance_due_days" type="number" min={0} max={120} defaultValue={v("balance_due_days", 30)} /></div>
          <div className="fld"><label htmlFor="cancellation_policy">Cancellation policy</label>
            <select id="cancellation_policy" name="cancellation_policy" defaultValue={v("cancellation_policy", "flexible")}><option value="free">Free: full refund until a date you choose</option><option value="flexible">Flexible: full 30+ days, half 15–29 days</option><option value="moderate">Moderate: full 60+ days, half 30–59 days</option></select></div>
          <div className="fld"><label htmlFor="free_cancel_days">For “Free”: full refund until (days before)</label><input id="free_cancel_days" name="free_cancel_days" type="number" min={0} max={120} defaultValue={v("free_cancel_days", 30)} /></div>
        </div>
        <p className="small muted" style={{ margin: 0 }}>Guests pay FindYogaRetreats. We hold the money and pay you, minus our commission, the day after the retreat starts. <a href="/cancellation-policies" style={{ textDecoration: "underline" }}>About the policies</a></p>
      </div>

      <div className="row">
        <button className="btn btn-outline" type="submit" name="intent" value="save">Save draft</button>
        {r?.status !== "pending" && <button className="btn btn-primary" type="submit" name="intent" value="submit">{r?.status === "approved" ? "Save and send for review" : "Submit for review"}</button>}
      </div>
      {r?.status === "approved" && <p className="small muted">Changing the title, description, deposit or cancellation terms of a live retreat sends it back for a quick review. Prices, dates, places and photos update straight away.</p>}
    </form>
    {r && r.status !== "archived" && (
      <form action={archiveRetreat} className="mt-2"><input type="hidden" name="id" value={r.id} /><button className="link-btn small" type="submit">Archive this retreat (hide it from guests)</button></form>
    )}
    </>
  );
}
