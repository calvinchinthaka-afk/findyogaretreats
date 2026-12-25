import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { StatusBadge } from "@/components/StatusBadge";
import { RetreatEditor } from "@/components/RetreatEditor";
import { ListingScore } from "@/components/ListingScore";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { getRetreatById } from "@/lib/retreats";
import type { RetreatVersion, Venue } from "@/lib/types";

export const metadata = { title: "Edit retreat | FindYogaRetreats", robots: { index: false } };

export default async function EditRetreat({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const v = await requireHost(`/host/retreats/${id}`);
  const r = await getRetreatById(id);
  if (!r || r.host_id !== v.host.id) redirect("/host/retreats");
  const db = admin();
  const [{ data: venues }, { data: open }, { data: bookings }] = await Promise.all([
    db.from("venues").select("*").eq("host_id", v.host.id),
    db.from("retreat_versions").select("*").eq("retreat_id", id).in("status", ["draft", "in_review", "changes_needed"]).order("created_at", { ascending: false }).limit(1).maybeSingle<RetreatVersion>(),
    db.from("bookings").select("retreat_date_id, guests_count").eq("retreat_id", id).in("status", ["confirmed", "completed"]),
  ]);
  const booked: Record<string, number> = {};
  for (const b of bookings ?? []) booked[b.retreat_date_id] = (booked[b.retreat_date_id] ?? 0) + b.guests_count;
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/retreats" area="host" />
        <main>
          <div className="pane-head"><div><h1>{open?.content.title ?? r.title}</h1><div className="status-line"><StatusBadge status={r.status} />{open && <StatusBadge status={open.status === "in_review" ? "in_review" : open.status} />}<a href={`/retreats/${r.slug}`} style={{ textDecoration: "underline" }}>{r.status === "live" ? "View live page" : "Preview"}</a></div></div></div>
          {sp.saved === "submitted" && <p className="notice"><b>Sent for review.</b> Moderators have been emailed. {r.status === "live" ? "Guests keep seeing the current version until it’s approved." : ""}</p>}
          {sp.saved && sp.saved !== "submitted" && <p className="notice">Saved.</p>}
          {sp.error && <p className="notice error">{sp.error}</p>}
          {open?.status === "changes_needed" && <p className="notice warn"><b>Changes needed:</b> {open.note}</p>}
          {(() => {
            const todo = ((r as unknown as { review_items?: { field: string; label: string; note: string }[] }).review_items ?? []);
            if (!todo.length && !(r.review_note && r.status === "changes_needed")) return null;
            return (
              <div className="panel review-todo">
                <h2>To do from our review</h2>
                <p className="muted small">{r.status === "live" ? "Your listing is still live." : "Your listing is off the site until these are fixed."} Make the changes below, then press “Send for review”.</p>
                <ol>{todo.map((t) => <li key={t.field}><b>{t.label}</b><span>{t.note}</span></li>)}</ol>
                {r.review_note && <p className="small"><b>Note from our team:</b> {r.review_note}</p>}
              </div>
            );
          })()}
          {open && open.scan_flags.length > 0 && <p className="notice warn"><b>Please check:</b> our scanner found possible contact details or links, which aren’t allowed: {open.scan_flags.map((f) => `“${f.match}” (${f.field})`).join(", ")}.</p>}
          {r.status === "live" && v.host.verification_status === "verified" && !v.host.payouts_enabled && <p className="notice warn">Guests can’t book until you <a href="/host/payouts">set up payouts</a>.</p>}
          {v.host.verification_status !== "verified" && <p className="notice warn">Your retreat can be approved once <a href="/host/verification">your verification</a> is complete.</p>}
          <ListingScore r={r} content={open?.content ?? r} />
          <RetreatEditor r={r} content={open?.content} userId={v.id} venues={(venues ?? []) as Venue[]} booked={booked} />
        </main>
      </div>
    </Shell>
  );
}
