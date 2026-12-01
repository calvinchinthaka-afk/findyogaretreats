import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { requireModerator } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";

export const metadata = { title: "Hosts | FindYogaRetreats", robots: { index: false } };

export default async function Hosts({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const sp = await searchParams;
  let q = admin().from("hosts").select("id, name, location, status, payouts_enabled, commission_rate, created_at").order("created_at", { ascending: false }).limit(300);
  if (sp.status) q = q.eq("status", sp.status);
  const { data } = await q;
  return (
    <ModShell viewer={v} current="/moderate/hosts">
      <div className="dash-top"><h1>Hosts</h1><div className="chips">{["", "pending", "approved", "rejected", "suspended"].map((s) => <a key={s} className={`chip${(sp.status ?? "") === s ? " on" : ""}`} href={`/moderate/hosts${s ? `?status=${s}` : ""}`}>{s || "All"}</a>)}</div></div>
      <div className="panel"><div className="table-wrap"><table className="data-table">
        <thead><tr><th>Host</th><th>Where</th><th>Status</th><th>Payouts</th><th>Commission</th><th></th></tr></thead>
        <tbody>{(data ?? []).map((h) => <tr key={h.id}><td><b>{h.name}</b></td><td>{h.location}</td><td><StatusBadge status={h.status} /></td><td>{h.payouts_enabled ? "Ready" : "Not set up"}</td><td>{h.commission_rate != null ? `${Math.round(Number(h.commission_rate) * 1000) / 10}%` : "Default"}</td><td><a className="btn btn-outline btn-sm" href={`/moderate/hosts/${h.id}`}>Open</a></td></tr>)}</tbody>
      </table></div></div>
    </ModShell>
  );
}
