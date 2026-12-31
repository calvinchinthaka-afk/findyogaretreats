import { redirect } from "next/navigation";
import { ScheduleView } from "@/components/ScheduleView";
import { draftSchedule } from "@/lib/schedule.ts";
import { requireViewer, staffCan } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { loadSchedule } from "@/lib/schedule-data";
import { dateRange } from "@/lib/format";

export const metadata = { title: "Schedule | FindYogaRetreats", robots: { index: false } };

/** Print view. "Print → Save as PDF" makes the PDF; the page sets the paper size for each format. */
export default async function PrintSchedule({ params, searchParams }: { params: Promise<{ dateId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { dateId } = await params;
  const sp = await searchParams;
  const v = await requireViewer(`/schedule/${dateId}`);
  const s = await loadSchedule(dateId);
  if (!s) redirect("/account");
  const guest = (await admin().from("bookings").select("id").eq("retreat_date_id", dateId).eq("guest_id", v.id).in("status", ["confirmed", "completed"]).limit(1).maybeSingle()).data;
  if (v.host?.id !== s.hostId && !guest && !staffCan(v, "bookings")) redirect("/account");
  if (guest && !s.schedule?.published_at && v.host?.id !== s.hostId) redirect("/account");
  const format = (["fold2", "fold3", "booklet"].includes(sp.format ?? "") ? sp.format : "fold2") as "fold2" | "fold3" | "booklet";
  const page = format === "booklet" ? "A5 portrait" : "A4 landscape";
  return (
    <>
      <style>{`@page { size: ${page}; margin: 10mm; } body { background: #e9e5dd; } .preview-bar, .site-header, .site-footer, .cookie-banner { display: none !important; }`}</style>
      <div className="print-bar no-print"><button type="button" className="btn btn-dark btn-sm" id="printBtn">Print or save as PDF</button><span className="small">Tip: choose “Save as PDF”, and “Two-sided” if your printer supports it.</span></div>
      <script dangerouslySetInnerHTML={{ __html: "document.addEventListener('click',e=>{if(e.target&&e.target.id==='printBtn')window.print()})" }} />
      <ScheduleView format={format} title={s.title} dates={dateRange(s.start, s.end)} days={s.schedule?.days?.length ? s.schedule.days : draftSchedule({ start: s.start, end: s.end, styles: [], inclusions: [] })}
        welcome={s.schedule?.welcome_note ?? null} template={s.schedule?.template ?? "classic"} venue={s.venue} />
    </>
  );
}
