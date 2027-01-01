import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { requireArea, isAdmin } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { ConfirmWord } from "@/components/ConfirmWord";
import { holdBooking, moderatorCancel } from "@/app/actions/moderate";
import { dateRange, money, today, addDays } from "@/lib/format";
import { env } from "@/lib/env";
import { heard } from "@/lib/say.ts";

export const metadata = { title: "Bookings & escrow | FindYogaRetreats", robots: { index: false } };

type Row = {
  id: string; ref: string; status: string; total_pence: number; amount_paid_pence: number; amount_refunded_pence: number; commission_rate: number; card_region: string | null;
  on_hold: boolean; hold_reason: string | null; balance_due_date: string | null; referral: boolean;
  retreat: { title: string }; host: { name: string; payouts_enabled: boolean }; date: { start_date: string; end_date: string };
  payouts: { amount_pence: number; reversed_pence: number; status: string; release_date: string; commission_pence: number; card_fee_pence: number }[];
};
const DONE: Record<string, string> = { held: "On hold: none of its payouts will be released.", released: "Hold removed.", cancelled: "Cancelled with a full refund. Guest and host have been emailed." };
const TABS = { escrow: "In escrow", hold: "On hold", overdue: "Balance overdue", paid: "Paid out" } as const;

export default async function ModBookings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireArea("bookings");
  const sp = await searchParams;
  const tab = (sp.tab ?? "escrow") as keyof typeof TABS;
  let q = admin().from("bookings")
    .select("id, ref, status, total_pence, amount_paid_pence, amount_refunded_pence, commission_rate, card_region, on_hold, hold_reason, balance_due_date, referral, retreat:retreats(title), host:hosts(name, payouts_enabled), date:retreat_dates!inner(start_date, end_date), payouts(amount_pence, reversed_pence, status, release_date, commission_pence, card_fee_pence)")
    .in("status", ["confirmed", "completed", "cancelled"]).limit(300);
  const term = sp.q?.replace(/[%,()]/g, "").trim();
  if (term) q = q.ilike("ref", `%${term}%`);
  else if (tab === "hold") q = q.eq("on_hold", true);
  else if (tab === "overdue") q = q.eq("status", "confirmed").lt("balance_due_date", today());
  else if (tab === "paid") q = q.lt("date.end_date", today()).gte("date.end_date", addDays(today(), -60));
  else q = q.gte("date.end_date", addDays(today(), -3));
  let rows = ((await q.order("created_at", { ascending: false })).data ?? []) as unknown as Row[];
  if (tab === "overdue") rows = rows.filter((b) => b.amount_paid_pence < b.total_pence);
  const sum = (b: Row, st: string) => b.payouts.filter((p) => p.status === st).reduce((s, p) => s + p.amount_pence - p.reversed_pence, 0);
  const totals = rows.reduce((t, b) => ({ held: t.held + sum(b, "scheduled"), released: t.released + sum(b, "released"), commission: t.commission + b.payouts.filter((p) => p.status !== "cancelled").reduce((s, p) => s + p.commission_pence + p.card_fee_pence, 0) }), { held: 0, released: 0, commission: 0 });
  return (
    <ModShell viewer={v} current="/moderate/bookings">
      <div className="dash-top"><h1>Bookings & escrow</h1><form className="row" method="get"><input className="input" name="q" defaultValue={sp.q} placeholder="Booking reference" /><button className="btn btn-dark btn-sm">Find</button></form></div>
      <div className="chips" style={{ marginBottom: 16 }}>{Object.entries(TABS).map(([k, l]) => <a key={k} className={`chip${!sp.q && k === tab ? " on" : ""}`} href={`/moderate/bookings?tab=${k}`}>{l}</a>)}</div>
      {sp.done && <p className="notice">{DONE[sp.done]}</p>}
      {sp.error && <p className="notice error">{sp.error === "reason" ? "Please give a reason." : sp.error === "word" ? "Nothing was cancelled. Type CANCEL in the box to confirm." : sp.error === "admin" ? "Only an admin can release held money or cancel with a refund. Moderators can put a booking on hold." : heard(sp.error)}</p>}
      <div className="stats"><div className="stat"><small>Scheduled to hosts</small><b>{money(totals.held)}</b></div><div className="stat"><small>Released</small><b>{money(totals.released)}</b></div><div className="stat"><small>Our commission</small><b>{money(totals.commission)}</b></div><div className="stat"><small>Hold-back</small><b>{Math.round(env.rates.holdbackPct * 100)}%</b><span className="flat">until 48h after the end</span></div></div>
      <div className="panel"><div className="table-wrap"><table className="data-table">
        <thead><tr><th>Booking</th><th>Retreat / host</th><th>Dates</th><th>Money</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{rows.map((b) => (
          <tr key={b.id}>
            <td><a href={`/booking/${b.ref}`}><b>{b.ref}</b></a><br /><span className="small muted">{b.card_region ?? "—"} card{b.referral ? " · host referral" : ""}</span></td>
            <td>{b.retreat.title}<br /><span className="small muted">{b.host.name}{b.host.payouts_enabled ? "" : " · payouts not set up"}</span></td>
            <td>{dateRange(b.date.start_date, b.date.end_date)}</td>
            <td>{money(b.amount_paid_pence)} of {money(b.total_pence)}{b.amount_refunded_pence ? ` · refunded ${money(b.amount_refunded_pence)}` : ""}<br /><span className="small muted">to host: {money(sum(b, "scheduled"))} scheduled, {money(sum(b, "released"))} paid · fee {Math.round(Number(b.commission_rate) * 1000) / 10}%</span></td>
            <td><StatusBadge status={b.status} />{b.on_hold && <><br /><span className="badge red">On hold</span><br /><span className="small">{b.hold_reason}</span></>}</td>
            <td style={{ minWidth: 220 }}>
              {(!b.on_hold || isAdmin(v)) ? (
              <form action={holdBooking} className="stack"><input type="hidden" name="id" value={b.id} /><input type="hidden" name="hold" value={b.on_hold ? "0" : "1"} />
                {!b.on_hold && <input className="input" name="reason" placeholder="Reason for hold" />}
                <button className="btn btn-outline btn-sm" type="submit">{b.on_hold ? "Release hold" : "Put on hold"}</button></form>
              ) : <p className="small muted">On hold. Only an admin can release it.</p>}
              {b.status === "confirmed" && isAdmin(v) && (
                <details className="mt-1"><summary className="small" style={{ cursor: "pointer" }}>Cancel with full refund</summary>
                  <form action={moderatorCancel} className="stack"><input type="hidden" name="id" value={b.id} /><input className="input" name="reason" placeholder="Reason (emailed to both)" required /><ConfirmWord id={`word-${b.id}`} /><button className="btn btn-outline btn-sm" type="submit" style={{ color: "#a3431f" }}>Cancel and refund</button></form></details>
              )}
            </td>
          </tr>))}</tbody>
      </table></div>{!rows.length && <p className="muted">No bookings here.</p>}</div>
    </ModShell>
  );
}
