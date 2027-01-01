import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { Icon } from "@/components/Icon";
import { StatusBadge } from "@/components/StatusBadge";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { env, isConfigured } from "@/lib/env";
import { startPayoutSetup, openStripeDashboard, refreshPayoutStatus } from "@/app/actions/host";
import { longDate, money } from "@/lib/format";
import { hostTakeHome } from "@/lib/money.ts";
import { heard } from "@/lib/say.ts";

export const metadata = { title: "Payouts | FindYogaRetreats", robots: { index: false } };

type Row = { id: string; kind: string; amount_pence: number; commission_pence: number; card_fee_pence: number; reversed_pence: number; release_date: string; status: string; released_at: string | null; error: string | null;
  booking: { ref: string; on_hold: boolean; card_region: string | null; retreat: { title: string } } };

export default async function Payouts({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/payouts");
  const sp = await searchParams;
  let h = v.host;
  let due: string[] = [];
  if (h.stripe_account_id && isConfigured.stripe() && (sp.returned || !h.payouts_enabled)) {
    const s = await refreshPayoutStatus(h.stripe_account_id).catch(() => null);
    if (s) { h = { ...h, payouts_enabled: s.ready }; due = s.requirements; }
  }
  const { data } = await admin().from("payouts").select("*, booking:bookings(ref, on_hold, card_region, retreat:retreats(title))").eq("host_id", h.id).neq("status", "cancelled").order("release_date").limit(400);
  const rows = (data ?? []) as unknown as Row[];
  const rate = h.commission_rate ?? env.rates.commission;
  const rates = { ...env.rates, commission: rate };
  const uk = hostTakeHome(150000, rates, "uk"), intl = hostTakeHome(150000, rates, "international");
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/payouts" area="host" />
        <main>
          <div className="dash-top"><h1>Payouts</h1>{h.payouts_enabled ? <span className="badge green"><Icon name="check" /> Bank account connected</span> : <span className="badge amber">Not set up</span>}</div>
          {sp.error && <p className="notice error">{heard(sp.error)}</p>}
          {!h.payouts_enabled && (
            <div className="panel stack">
              <h2>{h.stripe_account_id ? "Finish setting up payouts" : "Set up payouts"}</h2>
              <p className="muted" style={{ margin: 0 }}>Stripe checks your identity and bank account and pays you. It takes about 5 minutes on Stripe’s secure pages. Guests can’t book until this is done.</p>
              {due.length > 0 && <p className="notice warn">Stripe still needs: {due.slice(0, 6).join(", ").replace(/_/g, " ")}</p>}
              <form action={startPayoutSetup}><button className="btn btn-primary" type="submit">{h.stripe_account_id ? "Continue with Stripe" : "Set up payouts with Stripe"}</button></form>
            </div>
          )}
          <div className="panel mt-2">
            <h2>How you’re paid</h2>
            <ul className="cred-list">
              <li><Icon name="shield" /><span>Guests pay through Stripe, which holds the money until your retreat starts.</span></li>
              <li><Icon name="calendar" /><span>On the start date we release your share. We hold back {Math.round(env.rates.holdbackPct * 100)}% until 48 hours after the retreat ends, in case a guest reports a problem.</span></li>
              <li><Icon name="tag" /><span><b>{Math.round(rate * 100)}% for UK cards, plus {Math.round(env.rates.intlCardFee * 100)}% for international cards</b> to cover the higher processing cost. No listing, payout or monthly fees.</span></li>
              <li><Icon name="info" /><span>For bookings made months ahead, Stripe can only hold money for about 90 days, so we release it earlier.</span></li>
            </ul>
            <div className="table-wrap"><table className="data-table"><thead><tr><th>A £1,500 booking</th><th>UK card</th><th>International card</th></tr></thead><tbody>
              <tr><td>Commission</td><td>{money(uk.commission)}</td><td>{money(intl.commission)}</td></tr>
              <tr><td>International card top-up</td><td>£0</td><td>{money(intl.cardFee)}</td></tr>
              <tr><td><b>You keep</b></td><td><b>{money(uk.host)}</b></td><td><b>{money(intl.host)}</b></td></tr></tbody></table></div>
            {h.payouts_enabled && <form action={openStripeDashboard} className="mt-1"><button className="btn btn-outline btn-sm" type="submit">Open your Stripe dashboard</button></form>}
          </div>
          <div className="panel mt-2">
            <h2>Payout schedule</h2>
            {rows.length ? <div className="table-wrap"><table className="data-table">
              <thead><tr><th>Booking</th><th>Part</th><th>Commission</th><th>You get</th><th>Release</th></tr></thead>
              <tbody>{rows.map((p) => (
                <tr key={p.id}>
                  <td>{p.booking.ref}<br /><span className="small muted">{p.booking.retreat.title}{p.booking.card_region && p.booking.card_region !== "uk" ? ` · ${p.booking.card_region} card` : ""}</span></td>
                  <td>{p.kind === "main" ? "Main" : "Hold-back"}</td>
                  <td>– {money(p.commission_pence + p.card_fee_pence)}</td>
                  <td><b>{money(p.amount_pence - p.reversed_pence)}</b></td>
                  <td>{p.status === "released" ? <span className="badge green">Paid {longDate(p.released_at!)}</span> : p.booking.on_hold ? <span className="badge red">On hold</span> : <><StatusBadge status="scheduled" /> {longDate(p.release_date)}</>}{p.error && <><br /><small className="muted">{p.error}</small></>}</td>
                </tr>))}</tbody>
            </table></div> : <p className="muted">No payouts yet.</p>}
          </div>
        </main>
      </div>
    </Shell>
  );
}
