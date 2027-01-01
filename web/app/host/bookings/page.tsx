import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { StatusBadge } from "@/components/StatusBadge";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { ConfirmWord } from "@/components/ConfirmWord";
import { hostCancel } from "@/app/actions/booking";
import { bookedLines, type BookedExtra } from "@/lib/booking-options.ts";
import { dateRange, longDate, money, today } from "@/lib/format";
import { heard } from "@/lib/say.ts";

export const metadata = { title: "Bookings & guests | FindYogaRetreats", robots: { index: false } };

type Row = { id: string; ref: string; status: string; guests_count: number; total_pence: number; amount_paid_pence: number; room_choice: string | null; extras: BookedExtra[]; extra_nights: number; moved_from: string | null; booked_at: string | null;
  guest: { first_name: string | null; last_name: string | null; country_of_residence: string | null }; retreat: { title: string }; date: { id: string; start_date: string; end_date: string } };

const TABS = { upcoming: "Upcoming", past: "Past", cancelled: "Cancelled" } as const;

export default async function HostBookings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/bookings");
  const sp = await searchParams;
  const tab = (sp.tab ?? "upcoming") as keyof typeof TABS;
  const { data } = await admin().from("bookings")
    .select("id, ref, status, guests_count, total_pence, amount_paid_pence, room_choice, extras, extra_nights, moved_from, booked_at, guest:profiles(first_name, last_name, country_of_residence), retreat:retreats(title), date:retreat_dates(id, start_date, end_date)")
    .eq("host_id", v.host.id).in("status", ["confirmed", "completed", "cancelled"]).order("created_at", { ascending: false }).limit(400);
  const all = (data ?? []) as unknown as Row[];
  const t = today();
  const rows = all.filter((b) => tab === "cancelled" ? b.status === "cancelled" : tab === "past" ? b.status !== "cancelled" && b.date.end_date < t : b.status === "confirmed" && b.date.end_date >= t);
  // Group upcoming bookings by date: each date has its own guest board.
  const dates = new Map<string, { title: string; start: string; end: string; n: number }>();
  for (const b of all.filter((x) => x.status === "confirmed" && x.date.end_date >= t)) {
    const d = dates.get(b.date.id) ?? { title: b.retreat.title, start: b.date.start_date, end: b.date.end_date, n: 0 };
    d.n += b.guests_count; dates.set(b.date.id, d);
  }
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/bookings" area="host" />
        <main>
          <div className="dash-top"><h1>Bookings & guests</h1><div className="chips">{Object.entries(TABS).map(([k, l]) => <a key={k} className={`chip${k === tab ? " on" : ""}`} href={`/host/bookings?tab=${k}`}>{l}</a>)}</div></div>
          {sp.done && <p className="notice">Booking cancelled. The guest gets a full refund and has been emailed.</p>}
          {sp.error && <p className="notice error">{heard(sp.error)}</p>}
          {tab === "upcoming" && dates.size > 0 && (
            <div className="grid-3" style={{ marginBottom: 20 }}>{[...dates.entries()].sort((a, b) => a[1].start.localeCompare(b[1].start)).map(([id, d]) => (
              <a key={id} className="panel task-card" href={`/host/dates/${id}`}><b>{d.title}</b><small>{dateRange(d.start, d.end)} · {d.n} guest{d.n === 1 ? "" : "s"}</small><span className="small">Open guest board →</span></a>
            ))}</div>
          )}
          {rows.length ? <div className="panel"><div className="table-wrap"><table className="data-table">
            <thead><tr><th>Guest</th><th>Retreat</th><th>Dates</th><th>Paid / total</th><th>Status</th><th></th></tr></thead>
            <tbody>{rows.map((b) => (
              <tr key={b.id}>
                <td><b>{[b.guest.first_name, b.guest.last_name].filter(Boolean).join(" ")}</b>{b.guest.country_of_residence ? ` · ${b.guest.country_of_residence}` : ""}<br /><span className="small muted">{b.guests_count} guest{b.guests_count > 1 ? "s" : ""}{b.room_choice ? ` · ${b.room_choice}` : ""} · {b.ref}</span>{bookedLines(b).length > 0 && <><br /><span className="small">Added: {bookedLines(b).join(", ")}</span></>}</td>
                <td>{b.retreat.title}</td><td>{dateRange(b.date.start_date, b.date.end_date)}{b.moved_from && <><br /><span className="small muted">Moved from {longDate(b.moved_from)}</span></>}</td>
                <td>{money(b.amount_paid_pence)} / {money(b.total_pence)}</td><td><StatusBadge status={b.status} /></td>
                <td>{b.status === "confirmed" && b.date.start_date > t && (
                  <details><summary className="small" style={{ cursor: "pointer" }}>Cancel</summary>
                    <form action={hostCancel} className="stack" style={{ minWidth: 220 }}><input type="hidden" name="ref" value={b.ref} />
                      <textarea name="reason" placeholder="Reason (sent to the guest)" required style={{ minHeight: 70, width: "100%" }} />
                      <p className="small muted" style={{ margin: 0 }}>The guest gets a full refund. Host cancellations count towards your reliability score.</p>
                      <ConfirmWord id={`word-${b.id}`} />
                      <button className="btn btn-outline btn-sm" type="submit">Cancel and refund in full</button></form></details>)}</td>
              </tr>))}</tbody>
          </table></div></div> : <div className="empty"><h2>Nothing here yet</h2><p>Bookings will appear here.</p></div>}
        </main>
      </div>
    </Shell>
  );
}
