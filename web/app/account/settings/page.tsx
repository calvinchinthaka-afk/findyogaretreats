import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { isModerator, requireViewer } from "@/lib/auth";
import { saveSettings, deleteHealthInfo } from "@/app/actions/account";
import { COUNTRIES } from "@/lib/countries";

export const metadata = { title: "Settings | FindYogaRetreats", robots: { index: false } };

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireViewer("/account/settings");
  const sp = await searchParams;
  const p = v.profile;
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/account/settings" area="account" />
        <main>
          <div className="pane-head"><h1>Settings</h1></div>
          {sp.error && <p className="notice error">Sorry, that didn’t save. Please try again.</p>}
          {sp.saved && <p className="notice">{sp.saved === "health" ? "Your health information has been deleted." : "Saved."}</p>}
          <form action={saveSettings} className="panel stack" style={{ maxWidth: 640 }}>
            <div className="form-grid">
              <div className="fld"><label htmlFor="fn">First name</label><input id="fn" name="first_name" defaultValue={p.first_name ?? ""} /></div>
              <div className="fld"><label htmlFor="ln">Last name</label><input id="ln" name="last_name" defaultValue={p.last_name ?? ""} /></div>
              <div className="fld"><label htmlFor="ct">Country you live in</label><select id="ct" name="country" defaultValue={p.country_of_residence ?? "GB"}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
              <div className="fld"><label htmlFor="lg">Language</label><select id="lg" name="preferred_language" defaultValue={p.preferred_language}><option value="en">English</option><option value="de">Deutsch</option><option value="es">Español</option><option value="fr">Français</option></select></div>
            </div>
            <div className="fld"><label>Email</label><input value={v.email} disabled /></div>
            <label className="check"><input type="checkbox" name="marketing" defaultChecked={p.marketing_opt_in} /> Send me the newsletter and magazine (twice a month)</label>
            <div className="row"><button className="btn btn-dark" type="submit">Save</button><a className="btn btn-outline" href="/reset-password">Change password</a></div>
          </form>
          {(isModerator(v) || v.needsCode) && (
            <div className="panel mt-2" style={{ maxWidth: 640 }}>
              <h2>Two-step login</h2>
              <p className="muted">Our team uses a code from their phone as well as a password. Add a spare phone, so losing one doesn’t lock you out.</p>
              <a className="btn btn-outline btn-sm" href="/signin/code?manage=1&next=/account/settings">Manage my phones</a>
            </div>
          )}
          <form action={deleteHealthInfo} className="panel mt-2" style={{ maxWidth: 640 }}>
            <h2>Your data</h2>
            <p className="muted">We keep only what your bookings need. Health notes are optional and you can delete them any time.</p>
            <button className="btn btn-outline btn-sm" type="submit">Delete my health information</button>
          </form>
        </main>
      </div>
    </Shell>
  );
}
