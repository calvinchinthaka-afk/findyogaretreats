import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { startRetreat } from "@/app/actions/host";
import { requireHost } from "@/lib/auth";

export const metadata = { title: "New retreat | FindYogaRetreats", robots: { index: false } };

export default async function NewRetreat({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/retreats/new");
  const sp = await searchParams;
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/retreats" area="host" />
        <main>
          <div className="pane-head"><h1>New retreat</h1></div>
          {sp.error && <p className="notice error">{sp.error}</p>}
          <form action={startRetreat} className="panel stack">
            <p className="muted" style={{ margin: 0 }}>Start with these four. Then we’ll take you through the rest one step at a time, and save as you go.</p>
            <div className="fld"><label htmlFor="title">Title</label><input id="title" name="title" required minLength={5} maxLength={120} placeholder="7-Day Jungle Reset: Yoga, Breathwork & Balinese Healing" aria-describedby="titleHint" /><span className="hint" id="titleHint">Say how long, what kind of yoga and where. You can change it later.</span></div>
            <div className="form-grid">
              <div className="fld"><label htmlFor="days">Length in days</label><input id="days" name="days" type="number" inputMode="numeric" min={1} max={60} defaultValue={7} required /></div>
              <div className="fld"><label htmlFor="location">Town or area</label><input id="location" name="location" maxLength={120} placeholder="Ubud, Bali" /></div>
              <div className="fld"><label htmlFor="country">Country</label><input id="country" name="country" maxLength={80} placeholder="Indonesia" /></div>
            </div>
            <button className="btn btn-primary" type="submit">Start my retreat</button>
          </form>
        </main>
      </div>
    </Shell>
  );
}
