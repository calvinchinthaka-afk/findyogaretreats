import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { requireViewer } from "@/lib/auth";
import { saveProfile } from "@/app/actions/account";
import { PhotoPicker } from "@/components/PhotoPicker";
import { WriteWithEmily } from "@/components/WriteWithEmily";

export const metadata = { title: "My profile | FindYogaRetreats", robots: { index: false } };

export default async function MyProfile({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireViewer("/account/profile");
  const sp = await searchParams;
  const p = v.profile;
  const pub = (k: string) => <label className="check small"><input type="checkbox" name={`pub_${k}`} defaultChecked={p.visibility?.[k] === true} /> Public</label>;
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/account/profile" area="account" />
        <main>
          <div className="pane-head"><h1>My profile</h1><a className="btn btn-outline btn-sm" href={`/guests/${v.id}`}>See how it looks</a></div>
          {sp.error && <p className="notice error">Sorry, that didn’t save. Please try again.</p>}
          {sp.saved && <p className="notice">Saved.</p>}
          <p className="muted">Private by default: only hosts of retreats you’ve booked can see it. Tick “Public” for anything you’re happy for everyone to see. We only ever show your first name, never your surname, location or contact details.</p>
          <form action={saveProfile} className="panel stack" style={{ maxWidth: 700 }}>
            <div className="row between"><b>Show my profile publicly at all</b>{pub("profile")}</div>
            <div className="fld"><PhotoPicker name="photo_url" userId={v.id} initial={p.photo_url} />{pub("photo")}</div>
            <div className="fld"><label htmlFor="bio">About me</label><textarea id="bio" name="bio" defaultValue={p.bio ?? ""} /><WriteWithEmily target="bio" field="bio" />{pub("bio")}</div>
            <div className="form-grid">
              <div className="fld"><label htmlFor="lv">Yoga level</label><select id="lv" name="yoga_level" defaultValue={p.yoga_level ?? ""}><option value="">Choose…</option><option>Never tried it</option><option>A few classes</option><option>I practise regularly</option><option>I teach</option></select>{pub("yoga_level")}</div>
              <div className="fld"><label htmlFor="fs">Favourite styles</label><input id="fs" name="favourite_styles" defaultValue={p.favourite_styles.join(", ")} placeholder="Yin, Hatha" />{pub("favourite_styles")}</div>
            </div>
            <div className="fld"><label htmlFor="wy">Why I practise</label><textarea id="wy" name="why_yoga" defaultValue={p.why_yoga ?? ""} /><WriteWithEmily target="wy" field="why_yoga" />{pub("why_yoga")}</div>
            <div className="fld"><label htmlFor="rg">What I want from a retreat</label><textarea id="rg" name="retreat_goals" defaultValue={p.retreat_goals ?? ""} /><WriteWithEmily target="rg" field="retreat_goals" />{pub("retreat_goals")}</div>
            <button className="btn btn-dark" type="submit">Save profile</button>
          </form>
        </main>
      </div>
    </Shell>
  );
}
