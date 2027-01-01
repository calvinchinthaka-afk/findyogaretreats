import { ModShell } from "@/components/ModShell";
import { Icon } from "@/components/Icon";
import { isAdmin, requireModerator, staffAreas } from "@/lib/auth";
import type { Area } from "@/lib/staff.ts";
import { flaggedMessages } from "@/lib/flagged-data";
import { REPORT_TOPIC } from "@/lib/report.ts";
import { changesWaiting } from "@/lib/change-data";
import { picturesWaiting } from "@/lib/picture-data";
import { admin } from "@/lib/supabase/server";

export const metadata = { title: "Review queue | FindYogaRetreats", robots: { index: false } };
const DONE: Record<string, string> = { approve: "Approved and live. The host has been emailed.", changes: "Changes requested. The host has your note.", reject: "Rejected. The host has your note." };
const ERR: Record<string, string> = { area: "That page isn’t one of your areas. An admin can add it for you on the Team page.", admin: "Only admins can open that page." };

export default async function ModHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const sp = await searchParams;
  const db = admin(), areas = staffAreas(v), can = (a: Area) => areas.includes(a);
  const none = { data: null, count: null };
  const [{ data: versions }, { data: checks }, { count: holds }, { count: contacts }, { count: flagged }, { count: flaggedA }, { count: merch }, { data: overdue }, pictures, changes, reports, flaggedCount] = await Promise.all([
    !can("retreats") ? none : db.from("retreat_versions").select("id, retreat_id, submitted_at, scan_flags, content, retreat:retreats!retreat_versions_retreat_id_fkey(status, host:hosts(name, verification_status))").eq("status", "in_review").order("submitted_at"),
    !can("hosts") ? none : db.from("verifications").select("id, type, status, created_at, host:hosts(id, name)").in("status", ["pending", "requested"]).order("created_at"),
    !can("bookings") ? none : db.from("bookings").select("id", { count: "exact", head: true }).eq("on_hold", true),
    !can("messages") ? none : db.from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "new").neq("topic", REPORT_TOPIC),
    !can("community") ? none : db.from("community_posts").select("id", { count: "exact", head: true }).eq("status", "flagged"),
    !can("community") ? none : db.from("community_answers").select("id", { count: "exact", head: true }).eq("status", "flagged"),
    !can("magazine") ? none : db.from("merch_designs").select("id", { count: "exact", head: true }).eq("status", "approved"),
    !can("hosts") ? none : db.from("hosts").select("id, name, insurance_expiry_date").lt("insurance_expiry_date", new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)).eq("verification_status", "verified"),
    can("hosts") ? picturesWaiting() : 0,
    can("hosts") ? changesWaiting() : 0,
    can("messages") ? db.from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "new").eq("topic", REPORT_TOPIC).then((x) => x.count ?? 0) : 0,
    can("messages") ? flaggedMessages().then((x) => x.length) : 0,
  ]);
  const when = (d: string | null) => (d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
  const vs = ((versions ?? []) as unknown as { id: string; retreat_id: string; submitted_at: string | null; scan_flags: unknown[]; content: { title: string }; retreat: { status: string; host: { name: string; verification_status: string } } }[])
    .filter((x) => x.retreat.status !== "archived"); // removed listings need no decision
  const cs = ((checks ?? []) as unknown as { id: string; type: string; status: string; created_at: string; host: { id: string; name: string } }[]).filter((c) => c.type !== "id" && c.type !== "bank"); // Stripe decides those two
  return (
    <ModShell viewer={v} current="/moderate">
      <div className="dash-top"><h1>Review queue</h1>{can("retreats") && <span className="small muted">Target: listings within 24 hours, urgent safety items within 1 hour</span>}</div>
      {sp.error && ERR[sp.error] && <p className="notice error">{ERR[sp.error]}</p>}
      {!areas.length && <p className="notice warn">You don’t have any areas yet. Ask an admin to tick them for you on the Team page.</p>}
      {sp.done && <p className="notice">{DONE[sp.done] ?? "Done."}</p>}
      <div className="stats">
        {can("retreats") && <div className="stat"><small>Listings to review</small><b>{vs.length}</b></div>}
        {can("hosts") && <div className="stat"><small>Verification checks</small><b>{cs.length}</b></div>}
        {can("messages") && <div className="stat"><small>Reports</small><b>{reports}</b><a className="small" href="/moderate/reports">Open</a></div>}
        {can("messages") && <div className="stat"><small>Flagged messages</small><b>{flaggedCount}</b><a className="small" href="/moderate/flagged">Check</a></div>}
        {can("hosts") && <div className="stat"><small>Host changes to check</small><b>{changes}</b><a className="small" href="/moderate/changes">Check</a></div>}
        {can("hosts") && <div className="stat"><small>Pictures to check</small><b>{pictures}</b><a className="small" href="/moderate/pictures">Check</a></div>}
        {can("community") && <div className="stat"><small>Flagged community posts</small><b>{(flagged ?? 0) + (flaggedA ?? 0)}</b><a className="small" href="/moderate/community">Review</a></div>}
        {can("bookings") && <div className="stat"><small>Bookings on hold</small><b>{holds ?? 0}</b><a className="small" href="/moderate/bookings?tab=hold">View</a></div>}
      </div>
      {can("retreats") && <div className="panel">
        <h2>Listings</h2>
        {vs.length ? vs.map((x) => (
          <a key={x.id} className="task" href={`/moderate/retreats/${x.retreat_id}?version=${x.id}`}><span className="ico-circle"><Icon name="home" /></span>
            <div><b>{x.content.title}</b><small>{x.retreat.host.name} · {x.retreat.status === "live" ? "change to a live listing" : "new listing"} · sent {when(x.submitted_at)}{x.scan_flags.length ? ` · ⚠ ${x.scan_flags.length} automatic flag(s)` : ""}{x.retreat.host.verification_status !== "verified" ? " · host not verified yet" : ""}</small></div></a>
        )) : <p className="muted">Nothing waiting.</p>}
      </div>}
      {can("hosts") && <div className="panel mt-2">
        <h2>Verification</h2>
        {cs.length ? cs.map((c) => (
          <a key={c.id} className="task" href={`/moderate/hosts/${c.host.id}`}><span className="ico-circle"><Icon name="shield" /></span><div><b>{c.host.name}: {c.type.replaceAll("_", " ")}</b><small>{c.status === "requested" ? "Call to book" : "Document to check"} · {when(c.created_at)}</small></div></a>
        )) : <p className="muted">Nothing waiting.</p>}
        {(overdue ?? []).map((h) => <a key={h.id} className="task" href={`/moderate/hosts/${h.id}`}><span className="ico-circle"><Icon name="info" /></span><div><b>{h.name}: insurance expires {h.insurance_expiry_date}</b><small>Yearly recheck due</small></div></a>)}
      </div>}
      <div className="row mt-2">{can("magazine") && <a className="btn btn-outline btn-sm" href="/moderate/merch">Merch to check ({merch ?? 0})</a>}{can("messages") && <a className="btn btn-outline btn-sm" href="/moderate/contact">Contact messages ({contacts ?? 0})</a>}<a className="btn btn-outline btn-sm" href="/moderate/activity">{isAdmin(v) ? "Activity log" : "My activity"}</a>{isAdmin(v) && <a className="btn btn-outline btn-sm" href="/moderate/team">Team and access</a>}</div>
    </ModShell>
  );
}
