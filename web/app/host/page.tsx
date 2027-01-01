import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { Icon } from "@/components/Icon";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { money, today, longDate, dateRange } from "@/lib/format";
import { env } from "@/lib/env";
import { invitationsFor } from "@/lib/team-teachers";
import { earningsByMonth, places, trimMonths } from "@/lib/host-figures.ts";

export const metadata = { title: "Host dashboard | FindYogaRetreats", robots: { index: false } };

type Upcoming = { id: string; start_date: string; end_date: string; capacity: number; spots_left: number; retreat: { title: string } };
type Latest = { id: string; ref: string; status: string; guests_count: number; total_pence: number; booked_at: string | null; guest: { first_name: string | null; last_name: string | null } | null; retreat: { title: string } | null; date: { start_date: string; end_date: string } | null };
const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

export default async function HostHome() {
  const v = await requireHost("/host");
  const db = admin();
  const h = v.host;
  const [{ data: retreats }, { data: bookings }, { data: payouts }, { data: dates }, { count: unread }, invites, { data: latest }] = await Promise.all([
    db.from("retreats").select("id, title, status").eq("host_id", h.id).neq("status", "archived"),
    db.from("bookings").select("id, status, total_pence, guests_count, booked_at").eq("host_id", h.id).in("status", ["confirmed", "completed"]),
    db.from("payouts").select("amount_pence, reversed_pence, status, release_date, released_at").eq("host_id", h.id).in("status", ["scheduled", "released"]),
    db.from("retreat_dates").select("id, start_date, end_date, capacity, spots_left, retreat:retreats!inner(title, host_id)").eq("retreat.host_id", h.id).gte("end_date", today()).order("start_date").limit(200),
    db.from("messages").select("id, thread:threads!inner(host_id)", { count: "exact", head: true }).eq("thread.host_id", h.id).is("read_at", null).eq("blocked_content", false).neq("sender_id", v.id),
    invitationsFor(v.id),
    db.from("bookings").select("id, ref, status, guests_count, total_pence, booked_at, guest:profiles(first_name, last_name), retreat:retreats(title), date:retreat_dates(start_date, end_date)").eq("host_id", h.id).in("status", ["confirmed", "completed", "cancelled"]).order("booked_at", { ascending: false }).limit(3),
  ]);
  const bs = bookings ?? [];
  const month = today().slice(0, 7);
  const thisMonth = bs.filter((b) => (b.booked_at ?? "").startsWith(month));
  const ps = payouts ?? [];
  const scheduled = ps.filter((p) => p.status === "scheduled");
  const next = scheduled.sort((a, b) => a.release_date.localeCompare(b.release_date))[0];
  const paid = ps.filter((p) => p.status === "released").reduce((s, p) => s + p.amount_pence - p.reversed_pence, 0);
  const rs = retreats ?? [];
  const months = trimMonths(earningsByMonth(ps, today()), month), top = Math.max(1, ...months.map((m) => m.paid + m.coming));
  const open = (dates ?? []) as unknown as Upcoming[], full = places(open), booked = (latest ?? []) as unknown as Latest[];

  const todo: { icon: string; title: string; sub: string; href: string }[] = [];
  if (h.verification_status !== "verified") todo.push({ icon: "shield", title: "Finish verification", sub: "Your retreats go live once all five checks pass.", href: "/host/verification" });
  if (!h.payouts_enabled) todo.push({ icon: "tag", title: "Set up payouts", sub: "Guests can’t book until your Stripe account is ready.", href: "/host/payouts" });
  if (!rs.length) todo.push({ icon: "plus", title: "Add your first retreat", sub: "Save as a draft any time.", href: "/host/retreats/new" });
  for (const r of rs.filter((x) => x.status === "changes_needed")) todo.push({ icon: "edit", title: `Changes needed: ${r.title}`, sub: "See the moderator’s note.", href: `/host/retreats/${r.id}` });
  if (invites.length) todo.push({ icon: "users", title: invites.length === 1 ? `Teach on ${invites[0].retreat.title}?` : `${invites.length} invitations to teach`, sub: "Another host has asked to show you on their retreat.", href: "/host/teachers" });
  if (unread) todo.push({ icon: "chat", title: `${unread} unread message${unread > 1 ? "s" : ""}`, sub: "Fast replies help your ranking.", href: "/messages" });
  if (h.insurance_expiry_date && h.insurance_expiry_date < new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10)) todo.push({ icon: "info", title: "Insurance renewal due", sub: `Expires ${longDate(h.insurance_expiry_date)}. Upload the new certificate.`, href: "/host/verification" });

  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host" area="host" />
        <main>
          <div className="dash-top"><div><p className="eyebrow" style={{ marginBottom: 6 }}>{longDate(today())}</p><h1>Hello, {v.profile.first_name || h.name}</h1></div><a className="btn btn-primary btn-sm" href="/host/retreats/new"><Icon name="plus" style={{ width: 16 }} /> New retreat</a></div>
          <div className="stats">
            <div className="stat"><small>Bookings this month</small><b>{thisMonth.length}</b><span className="flat">{bs.length} in total</span></div>
            <div className="stat"><small>Booking value this month</small><b>{money(thisMonth.reduce((s, b) => s + b.total_pence, 0))}</b></div>
            <div className="stat"><small>Next payout</small><b>{next ? money(next.amount_pence) : "—"}</b><span className="flat">{next ? longDate(next.release_date) : "none scheduled"}</span></div>
            <div className="stat"><small>Paid to you</small><b>{money(paid)}</b><span className="flat">commission {Math.round((h.commission_rate ?? env.rates.commission) * 100)}%</span></div>
          </div>
          <div className="dash-grid">
            <div className="panel">
              <h2>To do</h2>
              {todo.length ? todo.map((t) => <a key={t.title} className="task" href={t.href}><span className="ico-circle"><Icon name={t.icon} /></span><div><b>{t.title}</b><small>{t.sub}</small></div></a>) : <p className="muted">All done.</p>}
            </div>
            <div className="panel">
              <div className="panel-top"><h2>Latest bookings</h2>{booked.length > 0 && <a className="small" href="/host/bookings">See all</a>}</div>
              {booked.length ? booked.map((b) => (
                <a key={b.id} className="task" href="/host/bookings"><span className="ico-circle"><Icon name="users" /></span>
                  <div><b>{[b.guest?.first_name, b.guest?.last_name].filter(Boolean).join(" ") || "Guest"} · {money(b.total_pence)}{b.status === "cancelled" && <span className="badge"> Cancelled</span>}</b>
                    <small>{b.retreat?.title}{b.date ? `, ${dateRange(b.date.start_date, b.date.end_date)}` : ""} · {b.guests_count} guest{b.guests_count === 1 ? "" : "s"}</small></div></a>
              )) : <p className="muted">No bookings yet.</p>}
            </div>
          </div>
          <section className="panel mt-2" aria-labelledby="places">
            <div className="panel-top"><h2 id="places">Places left</h2>{full.total > 0 && <span className="small muted">{full.sold} of {full.total} places booked</span>}</div>
            {open.length ? <ul className="fill-list">{open.slice(0, 12).map((d) => { const f = places([d]); return (
              <li key={d.id}><a href={`/host/dates/${d.id}`}><b>{d.retreat.title}</b><small>{dateRange(d.start_date, d.end_date)}</small></a>
                <span className="fill" aria-hidden="true"><i style={{ width: `${f.pct}%` }} /></span>
                <span className="small">{f.left ? `${f.left} of ${f.total} left` : "Full"}</span></li>); })}</ul> : <p className="muted">No upcoming dates. Add some from your retreat’s page.</p>}
            {open.length > 12 && <p className="small muted mt-1">Showing the next 12 of {open.length} dates.</p>}
          </section>
          <section className="panel mt-2" aria-labelledby="earnings">
            <div className="panel-top"><h2 id="earnings">Earnings by month</h2><a className="small" href="/host/payouts">See each payout</a></div>
            {ps.length ? <div className="table-wrap"><table className="data-table earn"><thead><tr><th>Month</th><th>Paid</th><th>Coming</th><th className="bar-cell"><span className="visually-hidden">Chart</span></th></tr></thead>
              <tbody>{months.map((m) => <tr key={m.month} className={m.month === month ? "now" : undefined}><td>{monthName(m.month)}{m.month === month && <span className="visually-hidden"> (this month)</span>}</td><td>{m.paid ? money(m.paid) : "—"}</td><td>{m.coming ? money(m.coming) : "—"}</td>
                <td className="bar-cell" aria-hidden="true"><span className="earn-bar"><i style={{ width: `${(m.paid / top) * 100}%` }} /><i className="next" style={{ width: `${(m.coming / top) * 100}%` }} /></span></td></tr>)}</tbody></table></div>
              : <p className="muted">Your earnings show here after your first booking.</p>}
            <p className="small muted mt-1">This is your share, after commission and refunds. “Coming” is money guests have paid that we’ll release to you.</p>
          </section>
          <div className="panel mt-2">
            <h2>Your referral link</h2>
            <p className="muted">Guests who book through your own link pay you a lower commission ({Math.round((h.referral_commission_rate ?? env.referralCommissionRate) * 100)}%).</p>
            <code className="copy-line">{env.siteUrl}/r/{h.slug}</code>
          </div>
        </main>
      </div>
    </Shell>
  );
}
