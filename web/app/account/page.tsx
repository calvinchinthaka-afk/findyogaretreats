import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { Icon } from "@/components/Icon";
import { StatusBadge } from "@/components/StatusBadge";
import { requireViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { dateRange, money, today } from "@/lib/format";

export const metadata = { title: "My trips | FindYogaRetreats", robots: { index: false } };

export default async function Account({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireViewer("/account");
  const sp = await searchParams;
  const { data } = await admin().from("bookings")
    .select("id, ref, status, total, amount_paid, currency, guests, retreat:retreats(title, slug, images, location, country), date:retreat_dates(start_date, end_date), room:retreat_rooms(name)")
    .eq("guest_id", v.id).neq("status", "pending_payment").order("created_at", { ascending: false });
  const trips = (data ?? []) as unknown as {
    id: string; ref: string; status: string; total: number; amount_paid: number; currency: string; guests: number;
    retreat: { title: string; slug: string; images: string[]; location: string; country: string };
    date: { start_date: string; end_date: string }; room: { name: string };
  }[];
  const upcoming = trips.filter((t) => t.date.end_date >= today() && ["confirmed", "requested"].includes(t.status));
  const other = trips.filter((t) => !upcoming.includes(t));

  const Trip = ({ t }: { t: (typeof trips)[number] }) => (
    <div className="trip">
      <img src={t.retreat.images[0] ?? "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=600&q=70"} alt="" />
      <div className="trip-body">
        <StatusBadge status={t.status} />
        <h3><a href={`/booking/${t.ref}`}>{t.retreat.title}</a></h3>
        <p>{[t.retreat.location, t.retreat.country].filter(Boolean).join(", ")}</p>
        <div className="trip-meta"><span><Icon name="calendar" /> {dateRange(t.date.start_date, t.date.end_date)}</span><span><Icon name="users" /> {t.guests} · {t.room.name}</span><span>Paid {money(t.amount_paid, t.currency)} of {money(t.total, t.currency)}</span></div>
      </div>
      <div className="trip-actions"><a className="btn btn-dark btn-sm" href={`/booking/${t.ref}`}>View booking</a></div>
    </div>
  );

  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/account" area="account" />
        <main>
          {sp.updated && <p className="notice">Your password has been changed.</p>}
          {sp.error === "not-moderator" && <p className="notice warn">That area is for moderators only.</p>}
          <div className="pane-head"><h1>My trips</h1><a className="btn btn-outline btn-sm" href="/search">Find a retreat</a></div>
          {upcoming.length ? upcoming.map((t) => <Trip key={t.id} t={t} />) : (
            <div className="empty"><div className="ico-circle"><Icon name="sun" /></div><h3>No upcoming trips yet</h3><p>When you book a retreat, it appears here with your payments and cancellation terms.</p><a className="btn btn-dark" href="/search">Find a retreat</a></div>
          )}
          {other.length > 0 && <><h2 className="mt-3" style={{ fontSize: 24, marginBottom: 14 }}>Past and cancelled</h2>{other.map((t) => <Trip key={t.id} t={t} />)}</>}
        </main>
      </div>
    </Shell>
  );
}
