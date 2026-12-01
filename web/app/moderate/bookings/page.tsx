import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { requireModerator } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { holdBooking, moderatorCancel } from "@/app/actions/moderate";
import { addDays, dateRange, money, today } from "@/lib/format";
import { env } from "@/lib/env";

export const metadata = { title: "Bookings & escrow | FindYogaRetreats", robots: { index: false } };

type Row = {
  id: string; ref: string; status: string; total: number; amount_paid: number; amount_refunded: number; currency: string; commission_rate: number;
  on_hold: boolean; hold_reason: string | null; first_name: string; last_name: string; email: string; balance_due_date: string | null;
  retreat: { title: string }; host: { name: string; payouts_enabled: boolean }; date: { start_date: string; end_date: string };
  payments: { amount: number; amount_refunded: number; status: string; released_at: string | null }[];
};
const DONE: Record<string, string> = { held: "Booking put on hold. The host won’t be paid until you release it.", released: "Hold removed.", cancelled: "Booking cancelled with a full refund. Guest and host have been emailed." };

export default async function ModBookings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const sp = await searchParams;
  const tab = sp.tab ?? "held";
  let q = admin().from("bookings")
    .select("id, ref, status, total, amount_paid, amount_refunded, currency, commission_rate, on_hold, hold_reason, first_name, last_name, email, balance_due_date, retreat:retreats(title), host:hosts(name, payouts_enabled), date:retreat_dates!inner(start_date, end_date), payments(amount, amount_refunded, status, released_at)")
    .neq("status", "pending_payment").limit(200);
  if (sp.q) q = q.or(`ref.ilike.%${sp.q.replace(/[%,()]/g, "")}%,email.ilike.%${sp.q.replace(/[%,()]/g, "")}%`);
  else if (tab === "hold") q = q.eq("on_hold", true);
  else if (tab === "requests") q = q.eq("status", "requested");
  else if (tab === "overdue") q = q.eq("status", "confirmed").lt("balance_due_date", today());
  else q = q.in("status", ["confirmed", "cancelled"]).gte("date.start_date", addDays(today(), -30)).lte("date.start_date", addDays(today(), 60));
  const { data } = await q.order("created_at", { ascending: false });
  let rows = (data ?? []) as unknown as Row[];
  if (tab === "overdue") rows = rows.filter((b) => b.amount_paid < b.total);
  const held = (b: Row) => b.payments.filter((p) => ["paid", "partially_refunded"].includes(p.status) && !p.released_at).reduce((s, p) => s + p.amount - p.amount_refunded, 0);
  const tabs = { held: "In escrow (±60 days)", hold: "On hold", requests: "Requests", overdue: "Balance overdue" };
  return (
    <ModShell viewer={v} current="/moderate/bookings">
      <div className="dash-top"><h1>Bookings &amp; escrow</h1>
        <form className="row" method="get"><input className="input" name="q" defaultValue={sp.q} placeholder="Ref or guest email" /><button className="btn btn-dark btn-sm">Find</button></form></div>
      <div className="chips" style={{ marginBottom: 18 }}>{Object.entries(tabs).map(([k, l]) => <a key={k} className={`chip${!sp.q && k === tab ? " on" : ""}`} href={`/moderate/bookings?tab=${k}`}>{l}</a>)}</div>
      {sp.done && <p className="notice">{DONE[sp.done]}</p>}
      {sp.error && <p className="notice error">{sp.error === "reason" ? "Please give a reason." : sp.error}</p>}
      <p className="small muted">Money is released to hosts {env.releaseDelayDays} day(s) after the start date by the daily job, unless the booking is on hold.</p>
      <div className="panel"><div className="table-wrap"><table className="data-table">
        <thead><tr><th>Booking</th><th>Retreat / host</th><th>Dates</th><th>Paid / held</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{rows.map((b) => (
          <tr key={b.id}>
            <td><a href={`/booking/${b.ref}`}><b>{b.ref}</b></a><br /><span className="small muted">{b.first_name} {b.last_name}<br />{b.email}</span></td>
            <td>{b.retreat.title}<br /><span className="small muted">{b.host.name}{b.host.payouts_enabled ? "" : " · payouts not set up"}</span></td>
            <td>{dateRange(b.date.start_date, b.date.end_date)}</td>
            <td>{money(b.amount_paid, b.currency)} of {money(b.total, b.currency)}<br /><span className="small muted">held {money(held(b), b.currency)} · fee {Math.round(Number(b.commission_rate) * 1000) / 10}%</span></td>
            <td><StatusBadge status={b.status} />{b.on_hold && <><br /><span className="badge red">On hold</span><br /><span className="small">{b.hold_reason}</span></>}</td>
            <td style={{ minWidth: 220 }}>
              <form action={holdBooking} className="stack">
                <input type="hidden" name="id" value={b.id} /><input type="hidden" name="hold" value={b.on_hold ? "0" : "1"} />
                {!b.on_hold && <input className="input" name="reason" placeholder="Reason for hold" />}
                <button className="btn btn-outline btn-sm" type="submit">{b.on_hold ? "Release hold" : "Put on hold"}</button>
              </form>
              {["confirmed", "requested"].includes(b.status) && (
                <details className="mt-1"><summary className="small" style={{ cursor: "pointer" }}>Cancel with full refund</summary>
                  <form action={moderatorCancel} className="stack"><input type="hidden" name="id" value={b.id} /><input className="input" name="reason" placeholder="Reason (emailed to both)" required /><button className="btn btn-outline btn-sm" type="submit" style={{ color: "#a3431f" }}>Cancel and refund {money(held(b), b.currency)}</button></form>
                </details>
              )}
            </td>
          </tr>
        ))}</tbody>
      </table></div>{!rows.length && <p className="muted">No bookings here.</p>}</div>
    </ModShell>
  );
}
