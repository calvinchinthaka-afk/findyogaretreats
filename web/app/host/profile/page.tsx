import { PhotoPicker } from "@/components/PhotoPicker";
import { WriteWithEmily } from "@/components/WriteWithEmily";
import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { updateHostProfile, saveTeacherStory } from "@/app/actions/host";
import { COUNTRIES } from "@/lib/countries";
import { TownCountry } from "@/components/Suggest";
import { TeacherFields } from "@/components/TeacherFields";
import { SocialFields } from "@/components/SocialFields";
import type { Teacher } from "@/lib/types";
import { heard } from "@/lib/say.ts";

export const metadata = { title: "Host profile | FindYogaRetreats", robots: { index: false } };

export default async function HostProfile({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/profile");
  const sp = await searchParams;
  const h = v.host;
  const db = admin();
  const [{ data: t }, { data: retreats }] = await Promise.all([
    db.from("teachers").select("*").eq("user_id", v.id).maybeSingle<Teacher>(),
    db.from("retreats").select("images").eq("host_id", h.id),
  ]);
  const gallery = [...new Set((retreats ?? []).flatMap((r) => (r.images ?? []) as string[]))];
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/profile" area="host" />
        <main>
          <div className="pane-head"><h1>Profile</h1><div className="row"><a className="btn btn-outline btn-sm" href={`/hosts/${h.slug}`}>View host page</a>{t && <a className="btn btn-outline btn-sm" href={`/teachers/${t.slug}`}>View teacher page</a>}</div></div>
          {sp.saved && <p className="notice">Saved.</p>}
          {sp.error && <p className="notice error">{heard(sp.error)}</p>}
          <form action={updateHostProfile} className="panel stack" style={{ maxWidth: 720 }}>
            <h2>Host profile</h2>
            <div className="fld"><label htmlFor="name">Business or teacher name</label><input id="name" name="name" required defaultValue={h.name} /></div>
            <div className="form-grid">
              <TownCountry label="Where you run retreats" countryName={null} town={h.location} />
              <div className="fld"><label htmlFor="country">Payout country</label><select id="country" name="country" defaultValue={h.country} disabled={!!h.stripe_account_id}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
                {h.stripe_account_id && <span className="hint">Fixed once payouts are set up.</span>}</div>
            </div>
            <div className="fld"><PhotoPicker name="photo_url" userId={v.id} initial={h.photo_url} label="Profile photo" /></div>
            <div className="fld"><label htmlFor="website">Website (for our checks only, never shown to guests)</label><input id="website" name="website" defaultValue={h.website ?? ""} /></div>
            <div className="fld"><label htmlFor="bio">About you</label><textarea id="bio" name="bio" defaultValue={h.bio ?? ""} /><WriteWithEmily target="bio" field="host_bio" /><span className="hint">No contact details, social handles or links.</span></div>
            <SocialFields initial={h.social} prefix="h_social" />
            <button className="btn btn-dark" type="submit" style={{ justifySelf: "start" }}>Save</button>
          </form>
          <form action={saveTeacherStory} className="panel stack mt-2" id="teacher-page" style={{ maxWidth: 720 }}>
            <h2>Teacher page and story</h2>
            <p className="muted" style={{ margin: 0 }}>Your teacher page works as a “link in bio”. Answer in your own words; we only fix spelling. Do other teachers work with you? <a href="/host/teachers" style={{ textDecoration: "underline" }}>Add their pages</a>.</p>
            <TeacherFields t={t} userId={v.id} gallery={gallery} name={[v.profile.first_name, v.profile.last_name].filter(Boolean).join(" ")} own />
            <button className="btn btn-dark" type="submit" style={{ justifySelf: "start" }}>Save teacher page</button>
          </form>
        </main>
      </div>
    </Shell>
  );
}
