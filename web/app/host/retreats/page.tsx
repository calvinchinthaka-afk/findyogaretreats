import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { Icon } from "@/components/Icon";
import { StatusBadge } from "@/components/StatusBadge";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";

export const metadata = { title: "Your retreats | FindYogaRetreats", robots: { index: false } };

export default async function HostRetreats({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/retreats");
  const sp = await searchParams;
  const { data } = await admin().from("retreats").select("id, slug, title, status, images, moderation_note, updated_at, dates:retreat_dates(start_date)").eq("host_id", v.host.id).order("updated_at", { ascending: false });
  const list = (data ?? []) as { id: string; slug: string; title: string; status: string; images: string[]; moderation_note: string | null; dates: { start_date: string }[] }[];
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/retreats" area="host" />
        <main>
          <div className="dash-top"><h1>Retreats</h1><a className="btn btn-primary btn-sm" href="/host/retreats/new"><Icon name="plus" style={{ width: 16 }} /> New retreat</a></div>
          {sp.archived && <p className="notice">Retreat archived. Guests can’t see it any more.</p>}
          {list.length ? (
            <div className="panel">
              {list.map((r) => (
                <div className="listing-row" key={r.id}>
                  {r.images[0] ? <img src={r.images[0]} alt="" /> : <div style={{ background: "var(--sand-2)", borderRadius: 12 }} />}
                  <div>
                    <h3>{r.title}</h3>
                    <div className="status-line"><StatusBadge status={r.status} /><span>{r.dates.length} date{r.dates.length === 1 ? "" : "s"}</span></div>
                    {r.moderation_note && ["changes_requested", "rejected"].includes(r.status) && <small>Moderator: {r.moderation_note}</small>}
                  </div>
                  <div className="row">
                    <a className="btn btn-outline btn-sm" href={`/retreats/${r.slug}`}>{r.status === "approved" ? "View" : "Preview"}</a>
                    <a className="btn btn-dark btn-sm" href={`/host/retreats/${r.id}`}><Icon name="edit" style={{ width: 15 }} /> Edit</a>
                  </div>
                </div>
              ))}
            </div>
          ) : <div className="empty"><div className="ico-circle"><Icon name="home" /></div><h3>No retreats yet</h3><p>Add your first retreat. You can save it as a draft and come back.</p><a className="btn btn-dark" href="/host/retreats/new">Add a retreat</a></div>}
        </main>
      </div>
    </Shell>
  );
}
