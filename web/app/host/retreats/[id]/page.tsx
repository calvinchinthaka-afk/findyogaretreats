import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { StatusBadge } from "@/components/StatusBadge";
import { RetreatEditor } from "@/components/RetreatEditor";
import { requireHost } from "@/lib/auth";
import { getRetreatById } from "@/lib/retreats";

export const metadata = { title: "Edit retreat | FindYogaRetreats", robots: { index: false } };

export default async function EditRetreat({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const v = await requireHost(`/host/retreats/${id}`);
  const r = await getRetreatById(id);
  if (!r || r.host_id !== v.host.id) redirect("/host/retreats");
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/retreats" area="host" />
        <main>
          <div className="pane-head"><div><h1>{r.title}</h1><div className="status-line"><StatusBadge status={r.status} /><a href={`/retreats/${r.slug}`} style={{ textDecoration: "underline" }}>{r.status === "approved" ? "View live page" : "Preview"}</a></div></div></div>
          {sp.saved === "submitted" && <p className="notice"><b>Sent for review.</b> Our moderators have been emailed and usually reply within 2 working days.</p>}
          {sp.saved === "1" && <p className="notice">Saved.</p>}
          {sp.error && <p className="notice error">{sp.error}</p>}
          {r.status === "changes_requested" && <p className="notice warn"><b>Changes requested:</b> {r.moderation_note}</p>}
          {r.status === "rejected" && <p className="notice error"><b>Not approved:</b> {r.moderation_note}</p>}
          {r.status === "pending" && <p className="notice warn">Waiting for review. You can still make changes.</p>}
          {r.status === "approved" && !v.host.payouts_enabled && <p className="notice warn">This retreat is live but guests can’t book until you <a href="/host/payouts">set up payouts</a>.</p>}
          <RetreatEditor r={r} userId={v.id} />
        </main>
      </div>
    </Shell>
  );
}
