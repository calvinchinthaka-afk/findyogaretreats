import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { ScheduleView } from "@/components/ScheduleView";
import { requireViewer } from "@/lib/auth";
import { loadBooking } from "@/lib/bookings";
import { loadSchedule } from "@/lib/schedule-data";
import { dateRange } from "@/lib/format";

export const metadata = { title: "Your schedule | FindYogaRetreats", robots: { index: false } };

/** The guest's mobile, digital schedule. */
export default async function GuestSchedule({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const v = await requireViewer(`/booking/${ref}/schedule`);
  const b = await loadBooking({ ref });
  if (!b || b.guest_id !== v.id) redirect("/account");
  const s = await loadSchedule(b.retreat_date_id);
  return (
    <Shell>
      <main className="wrap app-page" style={{ maxWidth: 720 }}>
        <a className="link-arrow small" href={`/booking/${b.ref}`}>← Back to booking</a>
        {s?.schedule?.published_at ? (
          <>
            <ScheduleView title={s.title} dates={dateRange(s.start, s.end)} days={s.schedule.days} welcome={s.schedule.welcome_note} template={s.schedule.template} venue={s.venue} />
            <p className="row mt-2"><a className="btn btn-outline btn-sm" href={`/schedule/${b.retreat_date_id}?format=fold2`}>Printable version</a></p>
          </>
        ) : <div className="empty mt-2"><h3>Your host is preparing the schedule</h3><p>We’ll email you as soon as it’s ready.</p></div>}
      </main>
    </Shell>
  );
}
