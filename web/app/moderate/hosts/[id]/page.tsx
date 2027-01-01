import { redirect } from "next/navigation";
import { RuleGroups } from "@/components/ModRules";
import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { isAdmin, requireArea } from "@/lib/auth";
import { ActivityList } from "@/components/ActivityList";
import { findActivity } from "@/lib/activity-data";
import { admin } from "@/lib/supabase/server";
import { checkVerification, recordVenueCall, updateHost } from "@/app/actions/moderate";
import { CHECKS } from "@/lib/verification";
import { checkLine, REGISTERS } from "@/lib/registers";
import { env } from "@/lib/env";
import { applicationRows } from "@/lib/host-application.ts";
import { shownSocial } from "@/lib/social.ts";
import type { Host, Teacher, Verification } from "@/lib/types";

const OTHER = { type: "other_insurance" as const, title: "Other insurance (optional)", how: "Travel, contents or anything else. Not needed to go live, and not shown to guests.", byStripe: false };

export const metadata = { title: "Host | FindYogaRetreats", robots: { index: false } };

export default async function HostReview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireArea("hosts");
  const { id } = await params;
  const sp = await searchParams;
  const db = admin();
  const { data: h } = await db.from("hosts").select("*, profile:profiles!hosts_user_id_fkey(email, first_name, last_name)").eq("id", id).maybeSingle();
  if (!h) redirect("/moderate/hosts");
  const host = h as Host & { profile: { email: string; first_name: string | null; last_name: string | null } | null };
  const [{ data: vers }, { data: retreats }, { count: cancels }, { data: teachers }, activity] = await Promise.all([
    db.from("verifications").select("*").eq("host_id", id).order("created_at", { ascending: false }),
    db.from("retreats").select("id, title, status").eq("host_id", id),
    db.from("bookings").select("id", { count: "exact", head: true }).eq("host_id", id).eq("cancelled_by", "host"),
    db.from("teachers").select("id, slug, display_name, user_id, social").eq("host_id", id).order("created_at"),
    findActivity(v, { host: id }, { size: 8 }),
  ]);
  const list = (vers ?? []) as Verification[];
  // Signed links to private documents, valid for 10 minutes.
  const links: Record<string, string> = {};
  for (const x of list.filter((y) => y.evidence_path)) {
    const { data } = await db.storage.from("host-documents").createSignedUrl(x.evidence_path!, 600);
    if (data) links[x.id] = data.signedUrl;
  }
  const pct = (n: number | null) => (n == null ? "" : String(Math.round(Number(n) * 1000) / 10));
  return (
    <ModShell viewer={v} current="/moderate/hosts">
      <div className="pane-head"><div><h1>{host.name}</h1><div className="status-line"><StatusBadge status={host.verification_status} /><span>{host.trust_status} host</span><span>{host.payouts_enabled ? "Payouts ready" : "Payouts not set up"}</span><a href={`/hosts/${host.slug}`} style={{ textDecoration: "underline" }}>Public page</a></div></div></div>
      {sp.saved && <p className="notice">Saved.</p>}
      {sp.error && <p className="notice error">{sp.error === "own" ? "This is your own host account, so someone else on the team has to decide." : "Please add a note explaining the decision."}</p>}
      <div className="dash-grid">
        <div className="panel stack">
          <dl className="kv">
            <dt>Account</dt><dd>{host.profile ? <>{[host.profile.first_name, host.profile.last_name].filter(Boolean).join(" ")} · <a href={`mailto:${host.profile.email}`}>{host.profile.email}</a></> : "Sample host (no login)"}</dd>
            <dt>Where</dt><dd>{host.location} · payouts in {host.country}</dd>
            <dt>Website</dt><dd>{host.website ?? "—"}</dd>
            <dt>Social pages</dt><dd>{shownSocial(host.social).length ? shownSocial(host.social).map((s) => <div key={s.key}><a href={s.url} target="_blank" rel="nofollow noopener noreferrer">{s.label}</a></div>) : "—"}</dd>
            <dt>Host cancellations</dt><dd>{cancels ?? 0}</dd>
            <dt>Risk score</dt><dd>{Number(host.risk_score).toFixed(0)}</dd>
          </dl>
          {host.bio && <p style={{ whiteSpace: "pre-line" }}>{host.bio}</p>}
          {applicationRows(host.application ?? {}).length > 0 && <><h2>What they told us</h2><dl className="kv">{applicationRows(host.application ?? {}).map(([k, val]) => <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{val}</dd></div>)}</dl></>}
          <h2>Retreats</h2>
          <ul className="timeline">{(retreats ?? []).map((r) => <li key={r.id}><a href={`/moderate/retreats/${r.id}`}>{r.title}</a><StatusBadge status={r.status} /></li>)}</ul>
          {(teachers ?? []).length > 0 && <><h2>Teacher pages</h2><ul className="timeline">{((teachers ?? []) as Pick<Teacher, "id" | "slug" | "display_name" | "user_id" | "social">[]).map((t) => <li key={t.id}><a href={`/teachers/${t.slug}`}>{t.display_name}</a><span className="small muted">{t.user_id ? "Their own page" : "Added by the host"}{shownSocial(t.social).map((s) => <span key={s.key}> · <a href={s.url} target="_blank" rel="nofollow noopener noreferrer">{s.label}</a></span>)}</span></li>)}</ul></>}
        </div>
        <form action={updateHost} className="panel mod-actions">
          <h2>Settings</h2>
          <input type="hidden" name="id" value={host.id} />
          {isAdmin(v) ? <>
          <div className="fld"><label>Commission % (blank = {Math.round(env.rates.commission * 100)}%)</label><input name="commission" type="number" step={0.5} min={0} max={50} defaultValue={pct(host.commission_rate)} /></div>
          <div className="fld"><label>Referral commission % (blank = {Math.round(env.referralCommissionRate * 100)}%)</label><input name="referral" type="number" step={0.5} min={0} max={50} defaultValue={pct(host.referral_commission_rate)} /></div>
          </> : <p className="small muted" style={{ margin: 0 }}>Commission is {pct(host.commission_rate) || Math.round(env.rates.commission * 100)}%. Only admins can change it.</p>}
          <div className="fld"><label>Trust level</label><select name="trust_status" defaultValue={host.trust_status}><option value="new">New (shows “New” label)</option><option value="standard">Standard</option><option value="trusted">Trusted (no waiting for a moderator)</option></select><small className="muted">A trusted host’s Community posts, pictures and changes don’t wait for a check. New listings still need approval, and contact details are always stopped. Guests see a “Trusted host” label.</small></div>
          <label className="check"><input type="checkbox" name="founding" defaultChecked={host.founding_host} /> Founding host</label>
          <div className="fld"><label>Note (needed to suspend; sent to the host)</label><textarea name="note" defaultValue={host.review_note ?? ""} /></div>
          <button className="btn btn-dark" name="action" value="update">Save settings</button>
          {host.verification_status === "suspended"
            ? <button className="btn btn-outline" name="action" value="reinstate">Reinstate</button>
            : <button className="btn btn-outline" name="action" value="suspend" style={{ color: "#a3431f" }}>Suspend (hides all listings)</button>}
        </form>
      </div>
      <div className="panel mt-2">
        <h2>Activity</h2>
        <ActivityList viewer={v} rows={activity.rows} host />
        {activity.total > activity.rows.length && <p className="mt-2"><a className="btn btn-outline btn-sm" href={`/moderate/activity?person=h:${host.id}&when=year`}>See all {activity.total} actions</a></p>}
      </div>
      <div className="panel mt-2">
        <h2>Verification checks</h2>
        <RuleGroups groups={["host", "teacher"]} folded />
        <p className="small muted">A real-looking file isn’t proof. Find the teacher on the register yourself, and confirm insurance with the insurer, using contact details from their own website and not from the document.</p>
        {[...CHECKS, OTHER].map((c) => {
          const items = list.filter((x) => x.type === c.type);
          return (
            <div key={c.type} className="ver-row">
              <div><b>{c.title}</b><br /><small className="muted">{c.how}</small></div>
              <div className="stack">
                {items.length ? items.map((x) => (
                  <div key={x.id} className="ver-item">
                    <div className="status-line"><StatusBadge status={x.status === "passed" ? "verified" : x.status === "failed" ? "rejected" : "pending"} /><small>{new Date(x.created_at).toLocaleDateString("en-GB")}{x.expires_at ? ` · expires ${x.expires_at}` : ""}{x.note ? ` · ${x.note}` : ""}</small>{checkLine(x.details) && <small><b>{checkLine(x.details)}</b></small>}{x.details?.register && REGISTERS[x.details.register]?.url && <a href={REGISTERS[x.details.register].url!} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>Look up on the register</a>}{links[x.id] && <a href={links[x.id]} target="_blank" rel="noopener noreferrer">Open document</a>}</div>
                    {(x.status === "pending" || x.status === "requested") && !c.byStripe && (
                      <form action={checkVerification} className="row">
                        <input type="hidden" name="id" value={x.id} />
                        {(c.type === "insurance" || c.type === "other_insurance") && <input className="input" type="date" name="expires_at" defaultValue={x.expires_at ?? ""} title="Expiry date" />}
                        <input className="input" name="note" placeholder={c.type === "certificate" ? "Register checked, e.g. YA ID 12345" : "Note"} />
                        <button className="btn btn-dark btn-sm" name="decision" value="pass">Pass</button><button className="btn btn-outline btn-sm" name="decision" value="fail">Fail</button>
                      </form>
                    )}
                  </div>
                )) : <small className="muted">Nothing yet.</small>}
                {c.type === "venue_call" && !items.some((x) => x.status === "passed") && (
                  <form action={recordVenueCall} className="row"><input type="hidden" name="host_id" value={host.id} /><input className="input" name="note" placeholder="Call notes" /><button className="btn btn-outline btn-sm">Record call as done</button></form>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </ModShell>
  );
}
