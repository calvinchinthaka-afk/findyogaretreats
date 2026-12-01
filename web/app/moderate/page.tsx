import { ModShell } from "@/components/ModShell";
import { Icon } from "@/components/Icon";
import { requireModerator } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";

export const metadata = { title: "Review queue | FindYogaRetreats", robots: { index: false } };

const DONE: Record<string, string> = { approved: "Approved. The host has been emailed.", changes_requested: "Changes requested. The host has been emailed your note.", rejected: "Rejected. The host has been emailed your note." };

export default async function ModHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const sp = await searchParams;
  const db = admin();
  const [{ data: retreats }, { data: hosts }, { count: holds }, { count: contacts }] = await Promise.all([
    db.from("retreats").select("id, title, submitted_at, host:hosts(name, status)").eq("status", "pending").order("submitted_at"),
    db.from("hosts").select("id, name, location, created_at").eq("status", "pending").order("created_at"),
    db.from("bookings").select("id", { count: "exact", head: true }).eq("on_hold", true),
    db.from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "new"),
  ]);
  const rs = (retreats ?? []) as unknown as { id: string; title: string; submitted_at: string | null; host: { name: string; status: string } }[];
  const when = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");
  return (
    <ModShell viewer={v} current="/moderate">
      <div className="dash-top"><h1>Review queue</h1></div>
      {sp.done && <p className="notice">{DONE[sp.done]}</p>}
      <div className="stats">
        <div className="stat"><small>Retreats to review</small><b>{rs.length}</b></div>
        <div className="stat"><small>Hosts to check</small><b>{hosts?.length ?? 0}</b></div>
        <div className="stat"><small>Bookings on hold</small><b>{holds ?? 0}</b><a className="small" href="/moderate/bookings?tab=hold">View</a></div>
        <div className="stat"><small>New contact messages</small><b>{contacts ?? 0}</b><a className="small" href="/moderate/contact">View</a></div>
      </div>
      <div className="panel">
        <h2>Retreats waiting</h2>
        {rs.length ? rs.map((r) => (
          <a key={r.id} className="task" href={`/moderate/retreats/${r.id}`}><span className="ico-circle"><Icon name="home" /></span><div><b>{r.title}</b><small>{r.host.name}{r.host.status !== "approved" ? ` (host ${r.host.status})` : ""} · sent {when(r.submitted_at)}</small></div></a>
        )) : <p className="muted">Nothing waiting.</p>}
      </div>
      <div className="panel mt-2">
        <h2>New hosts</h2>
        {hosts?.length ? hosts.map((h) => (
          <a key={h.id} className="task" href={`/moderate/hosts/${h.id}`}><span className="ico-circle"><Icon name="users" /></span><div><b>{h.name}</b><small>{h.location} · applied {when(h.created_at)}</small></div></a>
        )) : <p className="muted">Nothing waiting.</p>}
      </div>
    </ModShell>
  );
}
