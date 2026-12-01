import { redirect } from "next/navigation";
import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { requireModerator } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { reviewHost } from "@/app/actions/moderate";
import { env } from "@/lib/env";
import type { Host } from "@/lib/types";

export const metadata = { title: "Host | FindYogaRetreats", robots: { index: false } };

export default async function HostReview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const { id } = await params;
  const sp = await searchParams;
  const db = admin();
  const { data: h } = await db.from("hosts").select("*, profile:profiles!hosts_user_id_fkey(email, full_name, created_at)").eq("id", id).maybeSingle();
  if (!h) redirect("/moderate/hosts");
  const host = h as Host & { profile: { email: string; full_name: string | null; created_at: string } };
  const { data: retreats } = await db.from("retreats").select("id, title, status").eq("host_id", id);
  return (
    <ModShell viewer={v} current="/moderate/hosts">
      <div className="pane-head"><div><h1>{host.name}</h1><div className="status-line"><StatusBadge status={host.status} /><span>{host.payouts_enabled ? "Payouts ready" : "Payouts not set up"}</span></div></div></div>
      {sp.saved && <p className="notice">Saved. The host has been emailed if their status changed.</p>}
      {sp.error && <p className="notice error">Please write a note explaining the decision.</p>}
      <div className="dash-grid">
        <div className="panel stack">
          <dl className="kv">
            <dt>Account</dt><dd>{host.profile.full_name} · <a href={`mailto:${host.profile.email}`}>{host.profile.email}</a></dd>
            <dt>Where</dt><dd>{host.location} ({host.country})</dd>
            <dt>Website</dt><dd>{host.website ? <a href={host.website.startsWith("http") ? host.website : `https://${host.website}`} target="_blank" rel="noopener noreferrer">{host.website}</a> : "—"}</dd>
            <dt>Applied</dt><dd>{new Date(host.created_at).toLocaleDateString("en-GB")}</dd>
            <dt>Stripe</dt><dd>{host.stripe_account_id ?? "—"}</dd>
          </dl>
          {host.bio && <p style={{ whiteSpace: "pre-line" }}>{host.bio}</p>}
          <h3>Retreats</h3>
          <ul className="timeline">{(retreats ?? []).map((r) => <li key={r.id}><a href={`/moderate/retreats/${r.id}`}>{r.title}</a><StatusBadge status={r.status} /></li>)}</ul>
        </div>
        <form action={reviewHost} className="panel mod-actions">
          <h2>Decision</h2>
          <input type="hidden" name="id" value={host.id} />
          <p className="small muted" style={{ margin: 0 }}>Check: real business, website or social profile, teaching credentials, reviews elsewhere, no complaints.</p>
          <div className="fld"><label htmlFor="rate">Commission % (blank = default {Math.round(env.commissionRate * 100)}%)</label><input id="rate" name="commission_rate" type="number" min={0} max={50} step={0.5} defaultValue={host.commission_rate != null ? Number(host.commission_rate) * 100 : ""} /></div>
          <div className="fld"><label htmlFor="note">Note (sent to the host if rejected or suspended)</label><textarea id="note" name="note" defaultValue={host.review_note ?? ""} /></div>
          <button className="btn btn-primary" name="decision" value="approved">{host.status === "approved" ? "Save" : "Approve host"}</button>
          {host.status !== "rejected" && host.status !== "approved" && <button className="btn btn-outline" name="decision" value="rejected">Reject</button>}
          {host.status === "approved" && <button className="btn btn-outline" name="decision" value="suspended" style={{ color: "#a3431f" }}>Suspend (hides all their retreats)</button>}
          {host.status !== "pending" && host.status !== "approved" && <button className="btn btn-outline" name="decision" value="pending">Move back to pending</button>}
        </form>
      </div>
    </ModShell>
  );
}
