import { ModShell } from "@/components/ModShell";
import { Icon } from "@/components/Icon";
import { requireModerator } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";

export const metadata = { title: "Review queue | FindYogaRetreats", robots: { index: false } };
const DONE: Record<string, string> = { approve: "Approved and live. The host has been emailed.", changes: "Changes requested. The host has your note.", reject: "Rejected. The host has your note." };

export default async function ModHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const sp = await searchParams;
  const db = admin();
  const [{ data: versions }, { data: checks }, { count: holds }, { count: contacts }, { count: flagged }, { count: flaggedA }, { count: merch }, { data: overdue }] = await Promise.all([
    db.from("retreat_versions").select("id, retreat_id, submitted_at, scan_flags, content, retreat:retreats!retreat_versions_retreat_id_fkey(status, host:hosts(name, verification_status))").eq("status", "in_review").order("submitted_at"),
    db.from("verifications").select("id, type, status, created_at, host:hosts(id, name)").in("status", ["pending", "requested"]).order("created_at"),
    db.from("bookings").select("id", { count: "exact", head: true }).eq("on_hold", true),
    db.from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "new"),
    db.from("community_posts").select("id", { count: "exact", head: true }).eq("status", "flagged"),
    db.from("community_answers").select("id", { count: "exact", head: true }).eq("status", "flagged"),
    db.from("merch_designs").select("id", { count: "exact", head: true }).eq("status", "approved"),
    db.from("hosts").select("id, name, insurance_expiry_date").lt("insurance_expiry_date", new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)).eq("verification_status", "verified"),
  ]);
  const when = (d: string | null) => (d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
  const vs = ((versions ?? []) as unknown as { id: string; retreat_id: string; submitted_at: string | null; scan_flags: unknown[]; content: { title: string }; retreat: { status: string; host: { name: string; verification_status: string } } }[])
    .filter((x) => x.retreat.status !== "archived"); // removed listings need no decision
  const cs = ((checks ?? []) as unknown as { id: string; type: string; status: string; created_at: string; host: { id: string; name: string } }[]).filter((c) => c.type !== "id" && c.type !== "bank"); // Stripe decides those two
  return (
    <ModShell viewer={v} current="/moderate">
      <div className="dash-top"><h1>Review queue</h1><span className="small muted">Target: listings within 24 hours, urgent safety items within 1 hour</span></div>
      {sp.done && <p className="notice">{DONE[sp.done] ?? "Done."}</p>}
      <div className="stats">
        <div className="stat"><small>Listings to review</small><b>{vs.length}</b></div>
        <div className="stat"><small>Verification checks</small><b>{cs.length}</b></div>
        <div className="stat"><small>Flagged community posts</small><b>{(flagged ?? 0) + (flaggedA ?? 0)}</b><a className="small" href="/moderate/community">Review</a></div>
        <div className="stat"><small>Bookings on hold</small><b>{holds ?? 0}</b><a className="small" href="/moderate/bookings?tab=hold">View</a></div>
      </div>
      <div className="panel">
        <h2>Listings</h2>
        {vs.length ? vs.map((x) => (
          <a key={x.id} className="task" href={`/moderate/retreats/${x.retreat_id}?version=${x.id}`}><span className="ico-circle"><Icon name="home" /></span>
            <div><b>{x.content.title}</b><small>{x.retreat.host.name} · {x.retreat.status === "live" ? "change to a live listing" : "new listing"} · sent {when(x.submitted_at)}{x.scan_flags.length ? ` · ⚠ ${x.scan_flags.length} automatic flag(s)` : ""}{x.retreat.host.verification_status !== "verified" ? " · host not verified yet" : ""}</small></div></a>
        )) : <p className="muted">Nothing waiting.</p>}
      </div>
      <div className="panel mt-2">
        <h2>Verification</h2>
        {cs.length ? cs.map((c) => (
          <a key={c.id} className="task" href={`/moderate/hosts/${c.host.id}`}><span className="ico-circle"><Icon name="shield" /></span><div><b>{c.host.name}: {c.type.replaceAll("_", " ")}</b><small>{c.status === "requested" ? "Call to book" : "Document to check"} · {when(c.created_at)}</small></div></a>
        )) : <p className="muted">Nothing waiting.</p>}
        {(overdue ?? []).map((h) => <a key={h.id} className="task" href={`/moderate/hosts/${h.id}`}><span className="ico-circle"><Icon name="info" /></span><div><b>{h.name}: insurance expires {h.insurance_expiry_date}</b><small>Yearly recheck due</small></div></a>)}
      </div>
      <div className="row mt-2"><a className="btn btn-outline btn-sm" href="/moderate/merch">Merch to check ({merch ?? 0})</a><a className="btn btn-outline btn-sm" href="/moderate/contact">Contact messages ({contacts ?? 0})</a></div>
    </ModShell>
  );
}
