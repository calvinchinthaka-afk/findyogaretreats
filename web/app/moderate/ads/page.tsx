import { ModShell } from "@/components/ModShell";
import { MagUpload } from "@/components/MagUpload";
import { requireArea } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { saveAd } from "@/app/actions/issues";
import { money } from "@/lib/format";

export const metadata = { title: "Ads desk | FindYogaRetreats", robots: { index: false } };
const STATUS = ["enquiry", "booked", "ready", "live", "declined"];
const SIZE: Record<string, string> = { full: "Full page", half: "Half page", inside_cover: "Inside cover", back_cover: "Back cover" };

export default async function AdsDesk({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireArea("magazine");
  const sp = await searchParams;
  const db = admin();
  const [{ data: ads }, { data: issues }] = await Promise.all([
    db.from("magazine_ads").select("*").order("created_at", { ascending: false }),
    db.from("magazine_issues").select("id, number, title").order("number", { ascending: false }),
  ]);
  const revenue = (ads ?? []).filter((a) => ["booked", "ready", "live"].includes(a.status)).reduce((n, a) => n + (a.price_pence ?? 0), 0);
  return (
    <ModShell viewer={v} current="/moderate/ads">
      <div className="dash-top"><h1>Ads desk</h1><a className="btn btn-outline btn-sm" href="/magazine/advertise">Public advertise page</a></div>
      {sp.saved && <p className="notice">Saved.</p>}
      {sp.error && <p className="notice error">That picture is on another site. Upload it here instead, so it’s small and safe to show.</p>}
      <div className="stats" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        <div className="stat"><small>New enquiries</small><b>{(ads ?? []).filter((a) => a.status === "enquiry").length}</b></div>
        <div className="stat"><small>Booked or live</small><b>{(ads ?? []).filter((a) => ["booked", "ready", "live"].includes(a.status)).length}</b></div>
        <div className="stat"><small>Booked revenue</small><b>{money(revenue)}</b></div>
      </div>
      <p className="small muted">Enquiry → booked (agreed and invoiced) → ready (artwork in) → live (in a published issue). Put a ready advert on an “Advertisement” page in the issue editor.</p>
      {(ads ?? []).map((a) => (
        <form key={a.id} id={`ad-${a.id}`} action={saveAd} className="panel stack mt-1">
          <input type="hidden" name="id" value={a.id} />
          <div className="row between"><div><b>{a.advertiser}</b> · {SIZE[a.size]}{a.wanted_issue ? ` · wants ${a.wanted_issue}` : ""}<br /><span className="small muted">{a.contact_name} <a href={`mailto:${a.contact_email}`}>{a.contact_email}</a>{a.website ? ` · ${a.website}` : ""} · {new Date(a.created_at).toLocaleDateString("en-GB")}</span></div>
            <select className="input" name="status" defaultValue={a.status}>{STATUS.map((x) => <option key={x}>{x}</option>)}</select></div>
          {a.message && <p className="small" style={{ whiteSpace: "pre-line", margin: 0 }}>“{a.message}”</p>}
          <div className="form-grid">
            <div className="fld"><label>Headline</label><input name="headline" defaultValue={a.headline ?? ""} /></div>
            <div className="fld"><label>Link (https://…)</label><input name="link_url" defaultValue={a.link_url ?? ""} /></div>
            <div className="fld full"><label>Text</label><textarea name="body" defaultValue={a.body ?? ""} style={{ minHeight: 70 }} /></div>
            <div className="fld"><label>Picture on this site</label><input name="image_url" defaultValue={a.image_url ?? ""} /></div>
            <div className="fld"><label>Or upload the image</label><MagUpload name="image_upload" accept="image/*" folder="ads" /></div>
            <div className="fld"><label>Issue</label><select name="issue_id" defaultValue={a.issue_id ?? ""}><option value="">Not placed</option>{(issues ?? []).map((i) => <option key={i.id} value={i.id}>Issue {i.number}: {i.title}</option>)}</select></div>
            <div className="fld"><label>Price (£)</label><input name="price" type="number" min={0} step="1" defaultValue={a.price_pence != null ? a.price_pence / 100 : ""} /></div>
            <div className="fld full"><label>Internal notes</label><textarea name="notes" defaultValue={a.notes ?? ""} style={{ minHeight: 60 }} /></div>
          </div>
          <button className="btn btn-dark btn-sm" style={{ justifySelf: "start" }}>Save</button>
        </form>
      ))}
      {!ads?.length && <div className="empty"><h2>No enquiries yet</h2><p>Enquiries from the advertise page appear here.</p></div>}
    </ModShell>
  );
}
