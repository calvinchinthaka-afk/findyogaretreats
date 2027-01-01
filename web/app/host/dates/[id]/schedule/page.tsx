import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { ScheduleEditor } from "@/components/ScheduleEditor";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { saveSchedule } from "@/app/actions/schedule";
import { draftSchedule } from "@/lib/schedule.ts";
import { dateRange } from "@/lib/format";
import type { Schedule } from "@/lib/types";
import { heard } from "@/lib/say.ts";

export const metadata = { title: "Schedule builder | FindYogaRetreats", robots: { index: false } };

export default async function ScheduleBuilder({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const v = await requireHost(`/host/dates/${id}/schedule`);
  const db = admin();
  const { data: d } = await db.from("retreat_dates").select("*, retreat:retreats!inner(host_id, title, styles, inclusions)").eq("id", id).maybeSingle();
  const r = d?.retreat as { host_id: string; title: string; styles: string[]; inclusions: string[] } | undefined;
  if (!d || r!.host_id !== v.host.id) redirect("/host/bookings");
  const { data: s } = await db.from("schedules").select("*").eq("retreat_date_id", id).maybeSingle<Schedule & { draft?: Pick<Schedule, "days" | "welcome_note" | "template"> | null }>();
  const edit = s?.draft ?? s;
  const days = edit?.days?.length ? edit.days : draftSchedule({ start: d.start_date, end: d.end_date, styles: r!.styles, inclusions: r!.inclusions });
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/bookings" area="host" />
        <main>
          <div className="pane-head"><div><p className="eyebrow" style={{ marginBottom: 4 }}>{dateRange(d.start_date, d.end_date)}</p><h1>Schedule: {r!.title}</h1></div><a className="btn btn-outline btn-sm" href={`/host/dates/${id}`}>Guest board</a></div>
          {!s && <p className="notice">We’ve drafted a schedule from your listing. Edit it, then publish it to your guests.</p>}
          {s?.draft && sp.saved !== "1" && <p className="notice">You have changes guests can’t see yet. Publish them when you’re ready.</p>}
          {sp.saved === "published" && <p className="notice"><b>Published.</b> Guests have been emailed and see it in their booking.</p>}
          {sp.saved === "1" && <p className="notice">Saved. Guests don’t see changes until you publish.</p>}
          {sp.error && <p className="notice error">{heard(sp.error)}</p>}
          <div className="row" style={{ marginBottom: 16 }}>
            <span className="small muted">Print or save as PDF:</span>
            <a className="btn btn-outline btn-sm" href={`/schedule/${id}?format=fold2`} target="_blank">A4 folded in half</a>
            <a className="btn btn-outline btn-sm" href={`/schedule/${id}?format=fold3`} target="_blank">A4 folded in three</a>
            <a className="btn btn-outline btn-sm" href={`/schedule/${id}?format=booklet`} target="_blank">A5 booklet</a>
          </div>
          <form action={saveSchedule} className="stack">
            <input type="hidden" name="date_id" value={id} />
            <ScheduleEditor initial={days} welcome={edit?.welcome_note ?? ""} template={edit?.template ?? "classic"} />
            <div className="row"><button className="btn btn-outline" name="intent" value="save">Save draft</button><button className="btn btn-primary" name="intent" value="publish">Publish to guests</button></div>
            {s?.published_at && <p className="small muted">Last published {new Date(s.published_at).toLocaleString("en-GB")} (version {s.version}).</p>}
          </form>
        </main>
      </div>
    </Shell>
  );
}
