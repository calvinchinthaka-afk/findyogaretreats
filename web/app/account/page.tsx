import { photo, THUMB } from "@/lib/photo.ts";
import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { Icon } from "@/components/Icon";
import { StatusBadge } from "@/components/StatusBadge";
import { requireViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { dateRange, money, today } from "@/lib/format";
import { FALLBACK_IMG } from "@/components/RetreatCard";

export const metadata = { title: "My trips | FindYogaRetreats", robots: { index: false } };

type Trip = {
  id: string; ref: string; status: string; total_pence: number; amount_paid_pence: number; guests_count: number; room_choice: string | null;
  retreat: { title: string; slug: string; images: string[]; location: string | null; country: string | null };
  date: { start_date: string; end_date: string }; info: { pre_arrival_form_status: string } | null;
};

export default async function Account({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireViewer("/account");
  const sp = await searchParams;
  const { data } = await admin().from("bookings")
    .select("id, ref, status, total_pence, amount_paid_pence, guests_count, room_choice, retreat:retreats(title, slug, images, location, country), date:retreat_dates(start_date, end_date), info:booking_guest_info(pre_arrival_form_status)")
    .eq("guest_id", v.id).in("status", ["confirmed", "completed", "cancelled"]).order("created_at", { ascending: false });
  const trips = (data ?? []) as unknown as Trip[];
  const upcoming = trips.filter((t) => t.status === "confirmed" && t.date.end_date >= today()).sort((a, b) => a.date.start_date.localeCompare(b.date.start_date));
  const other = trips.filter((t) => !upcoming.includes(t));
  const missing = !v.profile.first_name || !v.profile.country_of_residence;

  const TripRow = ({ t }: { t: Trip }) => (
    <div className="trip">
      <img {...photo(t.retreat.images[0] ?? FALLBACK_IMG, THUMB)} alt="" />
      <div className="trip-body">
        <StatusBadge status={t.status} />
        <h3><a href={`/booking/${t.ref}`}>{t.retreat.title}</a></h3>
        <p>{[t.retreat.location, t.retreat.country].filter(Boolean).join(", ")}</p>
        <div className="trip-meta"><span><Icon name="calendar" /> {dateRange(t.date.start_date, t.date.end_date)}</span><span><Icon name="users" /> {t.guests_count}{t.room_choice ? ` · ${t.room_choice}` : ""}</span><span>Paid {money(t.amount_paid_pence)} of {money(t.total_pence)}</span></div>
      </div>
      <div className="trip-actions">
        <a className="btn btn-dark btn-sm" href={`/booking/${t.ref}`}>View booking</a>
        {t.status === "confirmed" && t.info?.pre_arrival_form_status !== "completed" && <a className="btn btn-outline btn-sm" href={`/booking/${t.ref}/pre-arrival`}>Pre-arrival form</a>}
      </div>
    </div>
  );

  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/account" area="account" />
        <main>
          {sp.updated && <p className="notice">Your password has been changed.</p>}
          {sp.error === "not-moderator" && <p className="notice warn">That area is for our moderators only.</p>}
          {missing && <p className="notice warn">Please <a href="/account/settings">add your name and country</a>. Hosts see your first name and country when you book.</p>}
          <div className="pane-head"><h1>My trips</h1><a className="btn btn-outline btn-sm" href="/search">Find a retreat</a></div>
          <h2 className="visually-hidden">Upcoming trips</h2>
          {upcoming.length ? upcoming.map((t) => <TripRow key={t.id} t={t} />) : (
            <div className="empty"><div className="ico-circle"><Icon name="sun" /></div><h2>No upcoming trips</h2><p>When you book a retreat, it appears here with your payments, schedule and cancellation terms.</p><a className="btn btn-dark" href="/search">Find a retreat</a></div>
          )}
          {other.length > 0 && <><h2 className="mt-3" style={{ fontSize: 24, marginBottom: 14 }}>Past and cancelled</h2>{other.map((t) => <TripRow key={t.id} t={t} />)}</>}
        </main>
      </div>
    </Shell>
  );
}
