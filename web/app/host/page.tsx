import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { Icon } from "@/components/Icon";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { money, today, longDate } from "@/lib/format";
import { env } from "@/lib/env";

export const metadata = { title: "Host dashboard | FindYogaRetreats", robots: { index: false } };

export default async function HostHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host");
  const sp = await searchParams;
  const db = admin();
  const h = v.host;
  const [{ data: retreats }, { data: bookings }, { data: payments }] = await Promise.all([
    db.from("retreats").select("id, title, status").eq("host_id", h.id).neq("status", "archived"),
    db.from("bookings").select("id, status, total, currency, date:retreat_dates(start_date)").eq("host_id", h.id).in("status", ["confirmed", "requested", "completed"]),
    db.from("payments").select("amount, amount_refunded, host_amount, released_at, status, booking:bookings!inner(host_id, commission_rate)").eq("booking.host_id", h.id).in("status", ["paid", "partially_refunded"]),
  ]);
  const b = (bookings ?? []) as unknown as { status: string; total: number; currency: string; date: { start_date: string } }[];
  const requests = b.filter((x) => x.status === "requested").length;
  const upcoming = b.filter((x) => x.status === "confirmed" && x.date.start_date >= today()).length;
  const pays = (payments ?? []) as unknown as { amount: number; amount_refunded: number; host_amount: number | null; released_at: string | null; booking: { commission_rate: number } }[];
  const heldForYou = pays.filter((p) => !p.released_at).reduce((s, p) => s + Math.round((p.amount - p.amount_refunded) * (1 - Number(p.booking.commission_rate))), 0);
  const paidOut = pays.filter((p) => p.released_at).reduce((s, p) => s + (p.host_amount ?? 0), 0);
  const rs = retreats ?? [];
  const live = rs.filter((r) => r.status === "approved").length;

  const todo: { icon: string; title: string; sub: string; href: string }[] = [];
  if (h.status === "pending") todo.push({ icon: "shield", title: "We’re checking your host account", sub: "Usually within 2 working days. You can prepare retreats meanwhile.", href: "/host/profile" });
  if (h.status === "rejected" || h.status === "suspended") todo.push({ icon: "info", title: `Your host account is ${h.status}`, sub: h.review_note ?? "Please contact us.", href: "/contact" });
  if (!h.payouts_enabled) todo.push({ icon: "tag", title: "Set up payouts", sub: "Guests can’t book until you add your bank details with Stripe.", href: "/host/payouts" });
  if (!rs.length) todo.push({ icon: "plus", title: "Add your first retreat", sub: "Takes about 15 minutes. Save as a draft any time.", href: "/host/retreats/new" });
  if (requests) todo.push({ icon: "calendar", title: `Answer ${requests} booking request${requests > 1 ? "s" : ""}`, sub: "Requests expire after 6 days.", href: "/host/bookings" });
  for (const r of rs.filter((x) => x.status === "changes_requested")) todo.push({ icon: "edit", title: `Changes requested: ${r.title}`, sub: "See the moderator’s note.", href: `/host/retreats/${r.id}` });

  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host" area="host" />
        <main>
          {sp.welcome && <p className="notice"><b>Welcome!</b> Your host account is created. Next: set up payouts and add your first retreat.</p>}
          <div className="dash-top"><div><p className="eyebrow" style={{ marginBottom: 6 }}>{longDate(today())}</p><h1>Hello, {h.name}</h1></div><a className="btn btn-primary btn-sm" href="/host/retreats/new"><Icon name="plus" style={{ width: 16 }} /> New retreat</a></div>
          <div className="stats">
            <div className="stat"><small>Live retreats</small><b>{live}</b><span className="flat">{rs.length} in total</span></div>
            <div className="stat"><small>Upcoming bookings</small><b>{upcoming}</b><span className="flat">{requests} request{requests === 1 ? "" : "s"}</span></div>
            <div className="stat"><small>Held for you</small><b>{money(heldForYou)}</b><span className="flat">paid after each retreat starts</span></div>
            <div className="stat"><small>Paid out</small><b>{money(paidOut)}</b><span className="flat">commission {Math.round((h.commission_rate ?? env.commissionRate) * 100)}%</span></div>
          </div>
          <div className="panel">
            <h2>To do</h2>
            {todo.length ? todo.map((t) => (
              <a key={t.title} className="task" href={t.href}><span className="ico-circle"><Icon name={t.icon} /></span><div><b>{t.title}</b><small>{t.sub}</small></div></a>
            )) : <p className="muted">All done. Nice.</p>}
          </div>
        </main>
      </div>
    </Shell>
  );
}
