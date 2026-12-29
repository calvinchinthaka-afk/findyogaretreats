import { photo, THUMB } from "@/lib/photo.ts";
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
  const { data } = await admin().from("retreats").select("id, slug, title, status, images, review_note, dates:retreat_dates(start_date), versions:retreat_versions!retreat_versions_retreat_id_fkey(status)").eq("host_id", v.host.id).order("updated_at", { ascending: false });
  const list = (data ?? []) as unknown as { id: string; slug: string; title: string; status: string; images: string[]; review_note: string | null; dates: { start_date: string }[]; versions: { status: string }[] }[];
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/retreats" area="host" />
        <main>
          <div className="dash-top"><h1>Retreats</h1><a className="btn btn-primary btn-sm" href="/host/retreats/new"><Icon name="plus" style={{ width: 16 }} /> New retreat</a></div>
          {sp.archived && <p className="notice">Retreat archived. Guests can’t see it any more.</p>}
          <h2 className="visually-hidden">Your retreats</h2>
          {list.length ? <div className="panel">{list.map((r) => {
            const pending = r.versions.some((x) => x.status === "in_review");
            const needs = r.versions.some((x) => x.status === "changes_needed");
            return (
              <div className="listing-row" key={r.id}>
                {r.images[0] ? <img {...photo(r.images[0], THUMB)} alt="" /> : <div style={{ background: "var(--sand-2)", borderRadius: 12 }} />}
                <div><h3>{r.title}</h3>
                  <div className="status-line"><StatusBadge status={r.status} />{r.status === "live" && pending && <span className="badge amber">Changes in review</span>}{needs && <span className="badge red">Changes needed</span>}<span>{r.dates.length} date{r.dates.length === 1 ? "" : "s"}</span></div>
                  {r.review_note && (needs || r.status === "changes_needed") && <small>Moderator: {r.review_note}</small>}</div>
                <div className="row"><a className="btn btn-outline btn-sm" href={`/retreats/${r.slug}`}>{r.status === "live" ? "View" : "Preview"}</a><a className="btn btn-dark btn-sm" href={`/host/retreats/${r.id}`}><Icon name="edit" style={{ width: 15 }} /> Edit</a></div>
              </div>);
          })}</div> : <div className="empty"><div className="ico-circle"><Icon name="home" /></div><h2>No retreats yet</h2><p>Add your first retreat. You can save it as a draft and come back.</p><a className="btn btn-dark" href="/host/retreats/new">Add a retreat</a></div>}
        </main>
      </div>
    </Shell>
  );
}
