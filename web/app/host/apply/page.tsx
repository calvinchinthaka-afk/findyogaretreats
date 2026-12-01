import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { getViewer } from "@/lib/auth";
import { applyAsHost } from "@/app/actions/host";
import { env } from "@/lib/env";
import { COUNTRIES } from "@/lib/countries";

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
        {sp.error && <p className="notice error">Please fill in your name and country.</p>}
        <form action={applyAsHost} className="panel stack mt-2">
          <div className="fld"><label htmlFor="name">Business or teacher name</label><input id="name" name="name" required minLength={2} placeholder="Sari Wellness House" /></div>
          <div className="form-grid">
            <div className="fld"><label htmlFor="location">Where you run retreats</label><input id="location" name="location" placeholder="Ubud, Bali" /></div>
            <div className="fld"><label htmlFor="country">Country your bank account is in</label>
              <select id="country" name="country" defaultValue="GB">{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
              <span className="hint">We pay you through Stripe in this country.</span></div>
          </div>
          <div className="fld"><label htmlFor="website">Website or Instagram</label><input id="website" name="website" placeholder="https://" /></div>
          <div className="fld"><label htmlFor="bio">About you</label><textarea id="bio" name="bio" placeholder="Your experience, teaching qualifications and how long you’ve been running retreats." /></div>
          <label className="check"><input type="checkbox" name="is_teacher" defaultChecked /> I also teach on my retreats (creates your teacher page)</label>
          <button className="btn btn-primary" type="submit">Create host account</button>
        </form>
      </main>
    </Shell>
  );
}
