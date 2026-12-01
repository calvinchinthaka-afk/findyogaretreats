import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { requireModerator } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { createIssue } from "@/app/actions/issues";

export const metadata = { title: "Magazine issues | FindYogaRetreats", robots: { index: false } };

export default async function Issues() {
  const v = await requireModerator();
  const db = admin();
  const [{ data }, { count: subs }] = await Promise.all([
    db.from("magazine_issues").select("*").order("number", { ascending: false }),
    db.from("newsletter_subscribers").select("id", { count: "exact", head: true }).is("unsubscribed_at", null),
  ]);
  return (
    <ModShell viewer={v} current="/moderate/issues">
      <div className="dash-top"><h1>Magazine issues</h1></div>
      <div className="stats" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        <div className="stat"><small>Published issues</small><b>{(data ?? []).filter((i) => i.status === "published").length}</b></div>
        <div className="stat"><small>PDF downloads</small><b>{(data ?? []).reduce((n, i) => n + i.downloads, 0)}</b></div>
        <div className="stat"><small>Readers on the list</small><b>{subs ?? 0}</b><span className="flat">useful for advertisers</span></div>
      </div>
      <div className="panel">
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Issue</th><th>Status</th><th>PDF</th><th>Downloads</th><th></th></tr></thead>
          <tbody>{(data ?? []).map((i) => (
            <tr key={i.id}><td><b>Issue {i.number}</b> · {i.title}</td><td><StatusBadge status={i.status === "published" ? "live" : "draft"} /></td><td>{i.pdf_url ? "Uploaded" : "—"}</td><td>{i.downloads}</td>
              <td className="row"><a className="btn btn-dark btn-sm" href={`/moderate/issues/${i.id}`}>Edit</a><a className="btn btn-outline btn-sm" href={`/magazine/${i.slug}`}>View</a></td></tr>
          ))}</tbody>
        </table></div>
        {!data?.length && <p className="muted">No issues yet.</p>}
      </div>
      <form action={createIssue} className="panel row mt-2">
        <div className="fld" style={{ flex: 1 }}><label htmlFor="t">New issue title</label><input id="t" name="title" placeholder="Spring 2027" required /></div>
        <button className="btn btn-primary" type="submit" style={{ alignSelf: "end" }}>Start a new issue</button>
      </form>
    </ModShell>
  );
}
