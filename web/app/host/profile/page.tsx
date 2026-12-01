import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { requireHost } from "@/lib/auth";
import { updateHostProfile } from "@/app/actions/host";
import { COUNTRIES } from "@/lib/countries";

export const metadata = { title: "Host profile | FindYogaRetreats", robots: { index: false } };

export default async function HostProfile({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/profile");
  const sp = await searchParams;
  const h = v.host;
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/profile" area="host" />
        <main>
          <div className="pane-head"><h1>Host profile</h1></div>
          {sp.saved && <p className="notice">Saved.</p>}
          {sp.error && <p className="notice error">Please check the form.</p>}
          <form action={updateHostProfile} className="panel stack" style={{ maxWidth: 700 }}>
            <div className="fld"><label htmlFor="name">Business or teacher name</label><input id="name" name="name" required defaultValue={h.name} /></div>
            <div className="form-grid">
              <div className="fld"><label htmlFor="location">Where you run retreats</label><input id="location" name="location" defaultValue={h.location ?? ""} /></div>
              <div className="fld"><label htmlFor="country">Payout country</label>
                <select id="country" name="country" defaultValue={h.country} disabled={!!h.stripe_account_id}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
                {h.stripe_account_id && <><input type="hidden" name="country" value={h.country} /><span className="hint">Fixed once payouts are set up. Contact us to change it.</span></>}</div>
            </div>
            <div className="fld"><label htmlFor="website">Website or Instagram</label><input id="website" name="website" defaultValue={h.website ?? ""} /></div>
            <div className="fld"><label htmlFor="bio">About you</label><textarea id="bio" name="bio" defaultValue={h.bio ?? ""} /></div>
            <button className="btn btn-dark" type="submit">Save</button>
          </form>
        </main>
      </div>
    </Shell>
  );
}
