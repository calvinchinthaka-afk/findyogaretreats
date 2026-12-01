import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { VenueRoomsEditor } from "@/components/EditorParts";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { saveVenue } from "@/app/actions/host";
import type { Room, Venue } from "@/lib/types";

export const metadata = { title: "Venues & rooms | FindYogaRetreats", robots: { index: false } };

function VenueForm({ venue, rooms }: { venue?: Venue; rooms: Room[] }) {
  return (
    <form action={saveVenue} className="panel stack mt-2">
      <input type="hidden" name="id" value={venue?.id ?? ""} />
      <h2>{venue ? venue.name : "Add a venue"}</h2>
      <div className="form-grid">
        <div className="fld"><label>Name</label><input name="name" required defaultValue={venue?.name} /></div>
        <div className="fld"><label>Country</label><input name="country" required defaultValue={venue?.country} /></div>
        <div className="fld"><label>Town or region</label><input name="region" defaultValue={venue?.region ?? ""} /></div>
        <div className="fld"><label>Time zone</label><input name="timezone" defaultValue={venue?.timezone ?? "Europe/London"} placeholder="e.g. Europe/Lisbon, Asia/Makassar" /><span className="hint">Retreat times are always shown in the venue’s time.</span></div>
        <div className="fld"><label>Latitude</label><input name="lat" type="number" step="any" defaultValue={venue?.lat ?? ""} /></div>
        <div className="fld"><label>Longitude</label><input name="lng" type="number" step="any" defaultValue={venue?.lng ?? ""} /></div>
        <div className="fld"><label>Wi-fi (shown on the schedule)</label><input name="wifi" defaultValue={venue?.wifi ?? ""} placeholder="In rooms only" /></div>
      </div>
      <div className="fld"><label>House rules</label><textarea name="house_rules" defaultValue={venue?.house_rules ?? ""} /></div>
      <h3>Rooms and beds</h3>
      <p className="small muted" style={{ margin: 0 }}>Used for the room plan on your guest board.</p>
      <VenueRoomsEditor initial={rooms.map((r) => ({ id: r.id, name: r.name, type: r.type, beds: String(r.beds) }))} />
      <button className="btn btn-dark" type="submit" style={{ justifySelf: "start" }}>Save venue</button>
    </form>
  );
}

export default async function Venues({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/venues");
  const sp = await searchParams;
  const db = admin();
  const { data: venues } = await db.from("venues").select("*, rooms(*)").eq("host_id", v.host.id).order("created_at");
  const list = (venues ?? []) as (Venue & { rooms: Room[] })[];
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/venues" area="host" />
        <main>
          <div className="dash-top"><h1>Venues & rooms</h1></div>
          {sp.saved && <p className="notice">Saved.</p>}
          {sp.error && <p className="notice error">{sp.error}</p>}
          {list.map((x) => <VenueForm key={x.id} venue={x} rooms={x.rooms.sort((a, b) => a.sort - b.sort)} />)}
          <VenueForm rooms={[]} />
        </main>
      </div>
    </Shell>
  );
}
