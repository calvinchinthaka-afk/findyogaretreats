import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { requireViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { loadBooking } from "@/lib/bookings";
import { savePreArrival } from "@/app/actions/booking";
import { dateRange } from "@/lib/format";
import type { BookingGuestInfo, GuestPrivate } from "@/lib/types";
import { heard } from "@/lib/say.ts";

export const metadata = { title: "Pre-arrival form | FindYogaRetreats", robots: { index: false } };

export default async function PreArrival({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { ref } = await params;
  const sp = await searchParams;
  const v = await requireViewer(`/booking/${ref}/pre-arrival`);
  const b = await loadBooking({ ref });
  if (!b || b.guest_id !== v.id) redirect("/account");
  const db = admin();
  const { data: p } = await db.from("guest_private_details").select("*").eq("user_id", v.id).maybeSingle<GuestPrivate>();
  const { data: i } = await db.from("booking_guest_info").select("*").eq("booking_id", b.id).maybeSingle<BookingGuestInfo>();
  const tz = b.retreat.venue_id ? (await db.from("venues").select("timezone").eq("id", b.retreat.venue_id).maybeSingle()).data?.timezone : null;
  const dt = (x: string | null | undefined) => (x ? x.slice(0, 16) : "");
  return (
    <Shell>
      <main className="wrap app-page" style={{ maxWidth: 780 }}>
        <p className="eyebrow">{b.retreat.title} · {dateRange(b.date.start_date, b.date.end_date)}</p>
        <h1>Pre-arrival form</h1>
        <p className="muted">Your host sees these details so they can collect you, cook for you and keep you safe. Access ends 30 days after the retreat. We save them to your profile so you don’t have to type them again next time.</p>
        {sp.error && <p className="notice error">{heard(sp.error)}</p>}
        <form action={savePreArrival} className="stack mt-2">
          <input type="hidden" name="ref" value={b.ref} />
          <div className="panel stack">
            <h2>Travel</h2>
            <div className="form-grid">
              <div className="fld"><label htmlFor="arr">Arrival (local time at the venue{tz ? `, ${tz}` : ""})</label><input id="arr" name="arrival_local" type="datetime-local" defaultValue={dt(i?.arrival_local)} /></div>
              <div className="fld"><label htmlFor="dep">Departure (local time)</label><input id="dep" name="departure_local" type="datetime-local" defaultValue={dt(i?.departure_local)} /></div>
              <div className="fld"><label htmlFor="fl">Flight number</label><input id="fl" name="flight_number" defaultValue={i?.flight_number ?? ""} placeholder="e.g. BA15" /></div>
              <div className="fld"><label htmlFor="pk">Do you need a pickup?</label><select id="pk" name="pickup_needed" defaultValue={i?.pickup_needed === null || i?.pickup_needed === undefined ? "" : i.pickup_needed ? "yes" : "no"}><option value="">Not sure yet</option><option value="yes">Yes please</option><option value="no">No, I’ll make my own way</option></select></div>
              <div className="fld full"><label htmlFor="tp">Your travel plan</label><select id="tp" name="travel_plan" defaultValue={i?.travel_plan ?? ""}><option value="">Choose…</option><option value="retreat_only">Just the retreat</option><option value="part_of_longer_trip">Part of a longer trip</option><option value="continuous_travel">I’m travelling long term</option></select></div>
            </div>
          </div>
          <div className="panel stack">
            <h2>Emergency contact</h2>
            <div className="form-grid">
              <div className="fld"><label htmlFor="en">Name</label><input id="en" name="emergency_contact_name" required defaultValue={p?.emergency_contact_name ?? ""} /></div>
              <div className="fld"><label htmlFor="er">Relationship</label><input id="er" name="emergency_contact_relationship" defaultValue={p?.emergency_contact_relationship ?? ""} placeholder="e.g. partner, parent" /></div>
              <div className="fld full"><label htmlFor="ep">Phone</label><input id="ep" name="emergency_contact_phone" type="tel" required defaultValue={p?.emergency_contact_phone ?? ""} /></div>
            </div>
          </div>
          <div className="panel stack">
            <h2>Yoga and food</h2>
            <div className="form-grid">
              <div className="fld"><label htmlFor="lv">Your yoga experience</label><select id="lv" name="yoga_level" defaultValue={i?.yoga_level ?? v.profile.yoga_level ?? ""}><option value="">Choose…</option><option>Never tried it</option><option>A few classes</option><option>I practise regularly</option><option>I teach</option></select></div>
              <div className="fld"><label htmlFor="dn">Dietary needs</label><input id="dn" name="dietary_needs" defaultValue={p?.dietary_needs ?? ""} placeholder="e.g. vegan, gluten-free" /></div>
              <div className="fld full"><label htmlFor="al">Allergies</label><input id="al" name="allergies" defaultValue={p?.allergies ?? ""} placeholder="e.g. nuts (severe)" /></div>
            </div>
          </div>
          <div className="panel stack">
            <h2>Health (optional)</h2>
            <p className="muted" style={{ margin: 0 }}>Injuries, pregnancy or conditions your teacher should know about. Only share what you’re comfortable with.</p>
            <div className="fld"><label htmlFor="hn">Health notes</label><textarea id="hn" name="health_notes" defaultValue={p?.health_notes ?? ""} /></div>
            <label className="check"><input type="checkbox" name="health_consent" defaultChecked={p?.health_consent} /> I consent to FindYogaRetreats storing this health information and sharing it with my host for this retreat. I can delete it any time.</label>
          </div>
          <button className="btn btn-primary" type="submit">Save and share with my host</button>
        </form>
      </main>
    </Shell>
  );
}
