import { PhotoPicker } from "@/components/PhotoPicker";
import { WriteWithEmily } from "@/components/WriteWithEmily";
import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { updateHostProfile, saveTeacherStory } from "@/app/actions/host";
import { COUNTRIES } from "@/lib/countries";
import { LANGS } from "@/lib/teachers";
import { TeacherMediaEditor } from "@/components/TeacherMediaEditor";

export const metadata = { title: "Host profile | FindYogaRetreats", robots: { index: false } };

const STORY: [string, string][] = [
  ["started", "How did you start yoga?"], ["why", "Why do you teach?"], ["inspires", "What inspires you?"], ["style", "Your style, and what’s different about it"],
  ["suits", "Who are your retreats for?"], ["take_home", "What do guests take home?"], ["fun_fact", "A fun fact about you"],
];

export default async function HostProfile({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/profile");
  const sp = await searchParams;
  const h = v.host;
  const db = admin();
  const [{ data: t }, { data: retreats }] = await Promise.all([
    db.from("teachers").select("*").eq("user_id", v.id).maybeSingle(),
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
          {sp.error && <p className="notice error">{sp.error}</p>}
          <form action={updateHostProfile} className="panel stack" style={{ maxWidth: 720 }}>
            <h2>Host profile</h2>
            <div className="fld"><label htmlFor="name">Business or teacher name</label><input id="name" name="name" required defaultValue={h.name} /></div>
            <div className="form-grid">
              <div className="fld"><label htmlFor="location">Where you run retreats</label><input id="location" name="location" defaultValue={h.location ?? ""} /></div>
              <div className="fld"><label htmlFor="country">Payout country</label><select id="country" name="country" defaultValue={h.country} disabled={!!h.stripe_account_id}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
                {h.stripe_account_id && <span className="hint">Fixed once payouts are set up.</span>}</div>
            </div>
            <div className="fld"><PhotoPicker name="photo_url" userId={v.id} initial={h.photo_url} label="Profile photo or logo" /></div>
            <div className="fld"><label htmlFor="website">Website (for our checks only, never shown to guests)</label><input id="website" name="website" defaultValue={h.website ?? ""} /></div>
            <div className="fld"><label htmlFor="bio">About you</label><textarea id="bio" name="bio" defaultValue={h.bio ?? ""} /><WriteWithEmily target="bio" field="host_bio" /><span className="hint">No contact details, social handles or links.</span></div>
            <button className="btn btn-dark" type="submit" style={{ justifySelf: "start" }}>Save</button>
          </form>
          <form action={saveTeacherStory} className="panel stack mt-2" style={{ maxWidth: 720 }}>
            <h2>Teacher page and story</h2>
            <p className="muted" style={{ margin: 0 }}>Your teacher page works as a “link in bio”. Answer in your own words; we only fix spelling.</p>
            <div className="form-grid">
              <div className="fld"><label>Name on your teacher page</label><input name="display_name" defaultValue={t?.display_name ?? [v.profile.first_name, v.profile.last_name].filter(Boolean).join(" ")} /></div>
              <div className="fld"><label>Years teaching</label><input name="years_teaching" type="number" min={0} max={70} defaultValue={t?.years_teaching ?? ""} /></div>
              <div className="fld"><label>Styles</label><input name="styles" defaultValue={(t?.styles ?? []).join(", ")} placeholder="Hatha, Yin" /></div>
              <div className="fld"><label htmlFor="expertise">Known for</label><input id="expertise" name="expertise" defaultValue={(t?.expertise ?? []).join(", ")} placeholder="Breathwork, back care" /></div>
              <div className="fld"><label htmlFor="teacher_location">Town or area</label><input id="teacher_location" name="teacher_location" defaultValue={t?.location ?? ""} placeholder="Ubud, Bali" /></div>
              <div className="fld"><label htmlFor="teacher_country">Country</label><input id="teacher_country" name="teacher_country" defaultValue={t?.country ?? ""} placeholder="Indonesia" /></div>
            </div>
            <div className="fld"><label htmlFor="tagline">One line about you</label><input id="tagline" name="tagline" maxLength={160} defaultValue={t?.tagline ?? ""} placeholder="Slow, breath-led Hatha for people who sit all day" /><span className="hint">Shown on your card in Find a teacher.</span></div>
            <div className="fld"><span className="lbl">Languages you teach in</span><div className="check-grid">{Object.entries(LANGS).map(([k, l]) => <label key={k}><input type="checkbox" name="languages" value={k} defaultChecked={(t?.languages ?? ["en"]).includes(k)} /> {l}</label>)}</div>
              <input type="hidden" name="other_languages" value={((t?.languages ?? []) as string[]).filter((x) => !(x in LANGS)).join(", ")} /></div>
            <div className="fld"><PhotoPicker name="teacher_photo" userId={v.id} initial={t?.photo_url} label="Teacher photo" /></div>
            <TeacherMediaEditor userId={v.id} gallery={gallery} initial={t?.media} />
            <div className="fld"><label>Certificates (one per line)</label><textarea name="certifications" defaultValue={((t?.certifications ?? []) as { name: string }[]).map((c) => c.name).join("\n")} placeholder="Yoga Alliance RYT-500" /></div>
            {STORY.map(([k, q]) => <div key={k} className="fld"><label htmlFor={`story_${k}`}>{q}</label><textarea id={`story_${k}`} name={`story_${k}`} defaultValue={(t?.story as Record<string, string> | undefined)?.[k] ?? ""} /><WriteWithEmily target={`story_${k}`} field="teacher_story" hint={q} /></div>)}
            <button className="btn btn-dark" type="submit" style={{ justifySelf: "start" }}>Save teacher page</button>
          </form>
        </main>
      </div>
    </Shell>
  );
}
