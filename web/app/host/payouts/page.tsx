import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { Icon } from "@/components/Icon";
import { StatusBadge } from "@/components/StatusBadge";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { isConfigured, env } from "@/lib/env";
import { startPayoutSetup, openStripeDashboard, refreshPayoutStatus } from "@/app/actions/host";
import { dateRange, longDate, money, addDays } from "@/lib/format";

export const metadata = { title: "Payouts | FindYogaRetreats", robots: { index: false } };

type Row = {
  id: string; kind: string; amount: number; amount_refunded: number; currency: string; status: string; commission: number | null; host_amount: number | null; released_at: string | null;
  booking: { ref: string; commission_rate: number; first_name: string; last_name: string; host_id: string; on_hold: boolean; date: { start_date: string; end_date: string } };
};

export default async function Payouts({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/payouts");
  const sp = await searchParams;
  let h = v.host;
  let due: string[] = [];
  if (h.stripe_account_id && isConfigured.stripe() && (sp.returned || !h.payouts_enabled)) {
    const s = await refreshPayoutStatus(h.id, h.stripe_account_id).catch(() => null);
    if (s) { h = { ...h, payouts_enabled: s.ready }; due = s.requirements; }
  }
  const { data } = await admin().from("payments")
    .select("id, kind, amount, amount_refunded, currency, status, commission, host_amount, released_at, booking:bookings!inner(ref, commission_rate, first_name, last_name, host_id, on_hold, date:retreat_dates(start_date, end_date))")
    .eq("booking.host_id", h.id).in("status", ["paid", "partially_refunded", "refunded"]).order("created_at", { ascending: false }).limit(300);
  const rows = (data ?? []) as unknown as Row[];
  const rate = h.commission_rate ?? env.commissionRate;

  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/payouts" area="host" />
        <main>
          <div className="dash-top"><h1>Payouts</h1>{h.payouts_enabled ? <span className="badge green"><Icon name="check" /> Bank account connected</span> : <span className="badge amber">Not set up</span>}</div>
          {!h.payouts_enabled && (
            <div className="panel stack">
              <h2>{h.stripe_account_id ? "Finish setting up payouts" : "Set up payouts"}</h2>
              <p className="muted" style={{ margin: 0 }}>We use Stripe to pay you. You’ll add your bank details and ID on Stripe’s secure pages, which takes about 5 minutes. Guests can’t book your retreats until this is done.</p>
              {due.length > 0 && <p className="notice warn">Stripe still needs: {due.slice(0, 6).join(", ").replace(/_/g, " ")}</p>}
              <form action={startPayoutSetup}><button className="btn btn-primary" type="submit">{h.stripe_account_id ? "Continue with Stripe" : "Set up payouts with Stripe"}</button></form>
            </div>
          )}
          <div className="panel mt-2">
            <h2>How you’re paid</h2>
            <ul className="cred-list">
              <li><Icon name="shield" /><span>Guests pay FindYogaRetreats. We hold the money safely until the retreat starts.</span></li>
              <li><Icon name="calendar" /><span>{env.releaseDelayDays} day{env.releaseDelayDays === 1 ? "" : "s"} after the start date, we send each payment to your Stripe account minus our <b>{Math.round(rate * 100)}% commission</b>. Stripe then pays your bank, usually within 2–7 days.</span></li>
              <li><Icon name="check" /><span>No listing fees, no card fees, no payout fees.</span></li>
            </ul>
            {h.payouts_enabled && <form action={openStripeDashboard} className="mt-1"><button className="btn btn-outline btn-sm" type="submit">Open your Stripe dashboard</button></form>}
          </div>
          <div className="panel mt-2">
            <h2>Payments</h2>
            {rows.length ? <div className="table-wrap"><table className="data-table">
              <thead><tr><th>Booking</th><th>Retreat dates</th><th>Payment</th><th>Commission</th><th>You get</th><th>Status</th></tr></thead>
              <tbody>{rows.map((p) => {
                const net = p.amount - p.amount_refunded;
                const commission = p.commission ?? Math.round(net * Number(p.booking.commission_rate));
                const yours = p.host_amount ?? net - commission;
                return (
                  <tr key={p.id}>
                    <td>{p.booking.ref}<br /><span className="small muted">{p.booking.first_name} {p.booking.last_name} · {p.kind}</span></td>
                    <td>{dateRange(p.booking.date.start_date, p.booking.date.end_date)}</td>
                    <td>{money(p.amount, p.currency)}{p.amount_refunded ? <><br /><span className="small muted">– {money(p.amount_refunded, p.currency)} refunded</span></> : null}</td>
                    <td>– {money(commission, p.currency)}</td>
                    <td><b>{money(yours, p.currency)}</b></td>
                    <td>{p.released_at ? <span className="badge green">Paid {longDate(p.released_at)}</span> : p.booking.on_hold ? <span className="badge red">On hold</span> : net <= 0 ? <StatusBadge status="refunded" /> : <span className="badge">Due {longDate(addDays(p.booking.date.start_date, env.releaseDelayDays))}</span>}</td>
                  </tr>
                );
              })}</tbody>
            </table></div> : <p className="muted">No payments yet.</p>}
          </div>
        </main>
      </div>
    </Shell>
  );
}
