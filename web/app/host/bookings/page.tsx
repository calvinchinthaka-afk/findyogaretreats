import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { StatusBadge } from "@/components/StatusBadge";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { hostRespond } from "@/app/actions/booking";
import { dateRange, money, today } from "@/lib/format";

export const metadata = { title: "Bookings | FindYogaRetreats", robots: { index: false } };

type Row = {
  id: string; ref: string; status: string; guests: number; first_name: string; last_name: string; email: string; phone: string | null;
  experience: string | null; diet: string | null; note: string | null; total: number; amount_paid: number; currency: string; on_hold: boolean;
  retreat: { title: string }; date: { start_date: string; end_date: string }; room: { name: string };
};

const TABS = { upcoming: "Upcoming", requests: "Requests", past: "Past", cancelled: "Cancelled" } as const;
const DONE: Record<string, string> = { accept: "Booking accepted and the guest’s card charged.", decline: "Request declined. The guest’s card hold is released.", cancel: "Booking cancelled. The guest gets a full refund." };

export default async function HostBookings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/bookings");
  const sp = await searchParams;
  const tab = (sp.tab as keyof typeof TABS) in TABS ? (sp.tab as keyof typeof TABS) : "upcoming";
  const { data } = await admin().from("bookings")
    .select("id, ref, status, guests, first_name, last_name, email, phone, experience, diet, note, total, amount_paid, currency, on_hold, retreat:retreats(title), date:retreat_dates(start_date, end_date), room:retreat_rooms(name)")
    .eq("host_id", v.host.id).neq("status", "pending_payment").order("created_at", { ascending: false }).limit(300);
  const all = (data ?? []) as unknown as Row[];
  const t = today();
  const rows = all.filter((b) =>
    tab === "requests" ? b.status === "requested" :
    tab === "cancelled" ? ["cancelled", "declined", "expired"].includes(b.status) :
    tab === "past" ? ["confirmed", "completed"].includes(b.status) && b.date.end_date < t :
    b.status === "confirmed" && b.date.end_date >= t,
  ).sort((a, b) => a.date.start_date.localeCompare(b.date.start_date) * (tab === "past" ? -1 : 1));
  const reqCount = all.filter((b) => b.status === "requested").length;

  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/bookings" area="host" />
        <main>
          <div className="dash-top"><h1>Bookings</h1>
            <div className="chips">{Object.entries(TABS).map(([k, label]) => <a key={k} className={`chip${k === tab ? " on" : ""}`} aria-pressed={k === tab} href={`/host/bookings?tab=${k}`}>{label}{k === "requests" && reqCount ? ` (${reqCount})` : ""}</a>)}</div></div>
          {sp.done && <p className="notice">{DONE[sp.done]}</p>}
          {sp.error && <p className="notice error">{sp.error}</p>}
          {rows.length ? (
            <div className="panel"><div className="table-wrap"><table className="data-table">
              <thead><tr><th>Guest</th><th>Retreat</th><th>Dates</th><th>Room</th><th>Total / paid</th><th>Status</th><th></th></tr></thead>
              <tbody>{rows.map((b) => (
                <tr key={b.id}>
                  <td><b>{b.first_name} {b.last_name}</b><br /><span className="small muted">{b.guests} guest{b.guests > 1 ? "s" : ""} · {b.experience ?? ""}<br /><a href={`mailto:${b.email}`}>{b.email}</a>{b.phone ? ` · ${b.phone}` : ""}</span>
                    {(b.diet || b.note) && <details><summary className="small">Notes</summary><p className="small">{b.diet && <>Diet: {b.diet}<br /></>}{b.note}</p></details>}</td>
                  <td>{b.retreat.title}<br /><span className="small muted">{b.ref}</span></td>
                  <td>{dateRange(b.date.start_date, b.date.end_date)}</td>
                  <td>{b.room.name}</td>
                  <td>{money(b.total, b.currency)}<br /><span className="small muted">{money(b.amount_paid, b.currency)} paid</span></td>
                  <td><StatusBadge status={b.status} />{b.on_hold && <><br /><span className="badge red">On hold</span></>}</td>
                  <td>
                    {b.status === "requested" && (
                      <div className="row">
                        <form action={hostRespond}><input type="hidden" name="ref" value={b.ref} /><button className="btn btn-dark btn-sm" name="answer" value="accept">Accept</button></form>
                        <form action={hostRespond}><input type="hidden" name="ref" value={b.ref} /><button className="btn btn-outline btn-sm" name="answer" value="decline">Decline</button></form>
                      </div>
                    )}
                    {b.status === "confirmed" && b.date.start_date > t && (
                      <details><summary className="small" style={{ cursor: "pointer" }}>Cancel</summary>
                        <form action={hostRespond} className="stack" style={{ minWidth: 220 }}>
                          <input type="hidden" name="ref" value={b.ref} /><input type="hidden" name="answer" value="cancel" />
                          <textarea name="reason" placeholder="Reason (sent to the guest)" required style={{ minHeight: 70, width: "100%" }} />
                          <button className="btn btn-outline btn-sm" type="submit">Cancel and refund in full</button>
                        </form></details>
                    )}
                  </td>
                </tr>
              ))}</tbody>
            </table></div></div>
          ) : <div className="empty"><h3>Nothing here yet</h3><p>{tab === "requests" ? "No requests waiting for an answer." : "Bookings will appear here."}</p></div>}
        </main>
      </div>
    </Shell>
  );
}
