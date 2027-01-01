import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { getViewer } from "@/lib/auth";
import { applyAsHost } from "@/app/actions/host";
import { env } from "@/lib/env";
import { TagsField, TownCountry } from "@/components/Suggest";
import { STYLE_IDEAS } from "@/lib/retreat-details";
import { COUNTRIES } from "@/lib/countries";
import { HOST_TYPES, PER_YEAR, GROUP_SIZE, PRICE_BAND, HELP_WANTED } from "@/lib/host-application.ts";
import { heard } from "@/lib/say.ts";

const Pick = ({ id, label, options, hint }: { id: string; label: string; options: Record<string, string>; hint?: string }) => (
  <div className="fld"><label htmlFor={id}>{label}</label><select id={id} name={id} defaultValue=""><option value="">Choose one</option>{Object.entries(options).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>{hint && <span className="hint">{hint}</span>}</div>
);

export const metadata = { title: "Become a host | FindYogaRetreats", robots: { index: false } };


export default async function Apply({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await getViewer();
  if (!v) redirect("/for-hosts?mode=up#sign-in");
  if (v.host) redirect("/host");
  const sp = await searchParams;
  return (
    <Shell>
      <main className="wrap app-page" style={{ maxWidth: 760 }}>
        <p className="eyebrow">List your retreat</p>
        <h1>Tell us about you</h1>
        <p className="muted">Listing is free. We charge {Math.round(env.rates.commission * 100)}% commission for UK cards, plus {Math.round(env.rates.intlCardFee * 100)}% for international cards to cover the higher processing cost. Nothing else. Before your retreats go live we check your identity and bank (through Stripe), your teaching certificate, your insurance, and have a short video call to see the venue.</p>
        {sp.error && <p className="notice error">{heard(sp.error)}</p>}
        <ol className="apply-steps" aria-label="How it works">
          <li><b>1. Tell us about you</b><span>This page. About two minutes.</span></li>
          <li><b>2. Pass our checks</b><span>ID, certificate, insurance and a video call.</span></li>
          <li><b>3. Build your listing</b><span>We score it as you go and show what to add.</span></li>
          <li><b>4. Go live</b><span>We usually review it within 24 hours.</span></li>
        </ol>
        <form action={applyAsHost} className="stack mt-2">
          <section className="panel stack">
          <h2>What kind of host are you?</h2>
          <div className="choice-grid">{Object.entries(HOST_TYPES).map(([k, [l, about]]) => <label key={k} className="choice"><input type="radio" name="host_type" value={k} required /><span><b>{l}</b><small>{about}</small></span></label>)}</div>
          <div className="fld"><label htmlFor="name">Business or teacher name</label><input id="name" name="name" required minLength={2} placeholder="Sari Wellness House" /></div>
          <div className="form-grid">
            <TownCountry label="Where you run retreats" countryName={null} />
            <div className="fld"><label htmlFor="country">Country your bank account is in</label>
              <select id="country" name="country" defaultValue="GB">{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
              <span className="hint">We pay you through Stripe in this country.</span></div>
          </div>
          <div className="fld"><label htmlFor="website">Website or Instagram</label><input id="website" name="website" placeholder="https://" /></div>
          <div className="fld"><label htmlFor="bio">About you</label><textarea id="bio" name="bio" placeholder="Your experience, teaching qualifications and how long you’ve been running retreats." /><span className="hint">Shown on your public page. No contact details or links.</span></div>
          </section>
          <section className="panel stack">
          <h2>Your retreats</h2>
          <p className="small muted" style={{ margin: 0 }}>Only our team sees these answers. They help us set you up and find you the right guests.</p>
          <div className="form-grid">
            <Pick id="per_year" label="How many retreats a year?" options={PER_YEAR} />
            <Pick id="group_size" label="Usual group size" options={GROUP_SIZE} />
            <Pick id="price_band" label="Usual price per person" options={PRICE_BAND} />
            <div className="fld"><label htmlFor="next_date">When is your next one?</label><input id="next_date" name="next_date" type="month" /><span className="hint">Leave blank if you don’t know yet.</span></div>
            <div className="fld"><label htmlFor="host_languages">Languages you host in</label><input id="host_languages" name="host_languages" placeholder="English, Spanish" /></div>
            <div className="fld"><label htmlFor="listed_elsewhere">Where else are you listed?</label><input id="listed_elsewhere" name="listed_elsewhere" placeholder="BookRetreats, your own site, nowhere yet" /></div>
          </div>
          <div className="fld"><span className="lbl">What would you like help with?</span><div className="check-grid">{HELP_WANTED.map((x) => <label key={x}><input type="checkbox" name="help" value={x} /> {x}</label>)}</div></div>
          </section>
          <section className="panel stack">
          <h2>If you teach</h2>
          <label className="check"><input type="checkbox" name="is_teacher" defaultChecked /> I also teach on my retreats (creates your teacher page)</label>
          <div className="form-grid">
            <div className="fld"><label htmlFor="years_teaching">Years teaching</label><input id="years_teaching" name="years_teaching" type="number" min={0} max={70} /></div>
            <TagsField id="styles" name="styles" label="Styles you teach" initial={[]} ideas={STYLE_IDEAS} placeholder="Hatha, Yin…" hint="Choose from the list, or type your own and press Enter." />
          </div>
          </section>
          <section className="panel stack">
          <h2>Our host standards</h2>
          <ul className="cred-list" style={{ margin: 0 }}>
            <li>I’ll reply to guests within 24 hours.</li>
            <li>My price here won’t be higher than on my own site or anywhere else.</li>
            <li>My photos and descriptions show the real place, rooms and teachers.</li>
            <li>I’ll keep guest messages and payments on FindYogaRetreats.</li>
          </ul>
          <label className="check"><input type="checkbox" name="agree" required /> I agree to these standards</label>
          <p className="small muted" style={{ margin: 0 }}>We keep a record of the changes you make to your profile, listings and bookings for 12 months. Our <a href="/legal#privacy" style={{ textDecoration: "underline" }}>privacy policy</a> says more.</p>
          <button className="btn btn-primary" type="submit">Create host account</button>
          </section>
        </form>
      </main>
    </Shell>
  );
}
