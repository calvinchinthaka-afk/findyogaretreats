import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { requireModerator } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";

export const metadata = { title: "All retreats | FindYogaRetreats", robots: { index: false } };
const STATUSES = ["all", "pending", "approved", "changes_requested", "draft", "rejected", "archived"];

export default async function AllRetreats({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const sp = await searchParams;
  const status = STATUSES.includes(sp.status ?? "") ? sp.status! : "all";
  let q = admin().from("retreats").select("id, slug, title, status, updated_at, host:hosts(name)").order("updated_at", { ascending: false }).limit(300);
  if (status !== "all") q = q.eq("status", status);
  if (sp.q) q = q.ilike("title", `%${sp.q.replace(/[%,]/g, "")}%`);
  const { data } = await q;
  const rows = (data ?? []) as unknown as { id: string; slug: string; title: string; status: string; updated_at: string; host: { name: string } }[];
  return (
    <ModShell viewer={v} current="/moderate/retreats">
      <div className="dash-top"><h1>All retreats</h1>
        <form className="row" method="get"><input className="input" name="q" defaultValue={sp.q} placeholder="Search titles" /><select className="input" name="status" defaultValue={status}>{STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select><button className="btn btn-dark btn-sm">Filter</button></form></div>
      <div className="panel"><div className="table-wrap"><table className="data-table">
        <thead><tr><th>Retreat</th><th>Host</th><th>Status</th><th>Updated</th><th></th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><td><a href={`/retreats/${r.slug}`}>{r.title}</a></td><td>{r.host.name}</td><td><StatusBadge status={r.status} /></td><td>{new Date(r.updated_at).toLocaleDateString("en-GB")}</td><td><a className="btn btn-outline btn-sm" href={`/moderate/retreats/${r.id}`}>Review</a></td></tr>)}</tbody>
      </table></div></div>
    </ModShell>
  );
}
