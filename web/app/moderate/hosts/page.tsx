import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { requireModerator } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";

export const metadata = { title: "Hosts | FindYogaRetreats", robots: { index: false } };

export default async function Hosts({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const sp = await searchParams;
  let q = admin().from("hosts").select("id, name, location, verification_status, trust_status, payouts_enabled, commission_rate, founding_host, risk_score, is_sample").order(sp.sort === "risk" ? "risk_score" : "created_at", { ascending: false }).limit(300);
  if (sp.status) q = q.eq("verification_status", sp.status);
  const rows = (await q).data ?? [];
  return (
    <ModShell viewer={v} current="/moderate/hosts">
      <div className="dash-top"><h1>Hosts & verification</h1>
        <div className="chips">{["", "pending", "unverified", "verified", "suspended"].map((x) => <a key={x} className={`chip${(sp.status ?? "") === x ? " on" : ""}`} href={`/moderate/hosts${x ? `?status=${x}` : ""}`}>{x || "All"}</a>)}<a className={`chip${sp.sort === "risk" ? " on" : ""}`} href="/moderate/hosts?sort=risk">Highest risk</a></div></div>
      <div className="panel"><div className="table-wrap"><table className="data-table">
        <thead><tr><th>Host</th><th>Where</th><th>Verification</th><th>Trust</th><th>Payouts</th><th>Commission</th><th>Risk</th><th></th></tr></thead>
        <tbody>{rows.map((h) => <tr key={h.id}><td><b>{h.name}</b>{h.founding_host && <span className="badge green"> founding</span>}{h.is_sample && <span className="badge"> sample</span>}</td><td>{h.location}</td><td><StatusBadge status={h.verification_status} /></td><td>{h.trust_status}</td><td>{h.payouts_enabled ? "Ready" : "—"}</td><td>{h.commission_rate != null ? `${Math.round(Number(h.commission_rate) * 1000) / 10}%` : "Default"}</td><td>{Number(h.risk_score).toFixed(0)}</td><td><a className="btn btn-outline btn-sm" href={`/moderate/hosts/${h.id}`}>Open</a></td></tr>)}</tbody>
      </table></div></div>
    </ModShell>
  );
}
