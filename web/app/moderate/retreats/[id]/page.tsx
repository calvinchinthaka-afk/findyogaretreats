import { redirect } from "next/navigation";
import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { requireModerator } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { getRetreatById } from "@/lib/retreats";
import { reviewRetreat } from "@/app/actions/moderate";
import { dateRange, money, POLICY_LABEL } from "@/lib/format";
import { policySummary } from "@/lib/policy";

export const metadata = { title: "Review retreat | FindYogaRetreats", robots: { index: false } };

export default async function ReviewRetreat({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const { id } = await params;
  const sp = await searchParams;
  const r = await getRetreatById(id);
  if (!r) redirect("/moderate");
  const { data: history } = await admin().from("moderation_log").select("action, note, created_at, moderator:profiles(full_name, email)").eq("entity", "retreat").eq("entity_id", id).order("created_at", { ascending: false });
  const checks = [
    [r.images.length >= 3, `${r.images.length} photos (aim for 3+)`],
    [(r.description ?? "").length >= 300, `Description ${(r.description ?? "").length} characters`],
    [r.rooms.length > 0, `${r.rooms.length} room(s) with prices`],
    [r.dates.length > 0, `${r.dates.length} date(s)`],
    [r.host.status === "approved", `Host is ${r.host.status}`],
    [r.host.payouts_enabled, r.host.payouts_enabled ? "Payouts set up" : "Payouts not set up yet (guests can’t book)"],
  ] as const;
  return (
    <ModShell viewer={v} current="/moderate">
      <div className="pane-head"><div><p className="eyebrow" style={{ marginBottom: 4 }}>{r.host.name}</p><h1>{r.title}</h1><div className="status-line"><StatusBadge status={r.status} /><a href={`/retreats/${r.slug}`} target="_blank" style={{ textDecoration: "underline" }}>Open the guest page</a> · <a href={`/moderate/hosts/${r.host_id}`} style={{ textDecoration: "underline" }}>Host details</a></div></div></div>
      {sp.error && <p className="notice error">Please write a note for the host explaining what to change.</p>}
      <div className="dash-grid">
        <div className="panel stack">
          <h2>Checklist</h2>
          <ul className="cred-list">{checks.map(([ok, label]) => <li key={label}><span>{ok ? "✅" : "⚠️"}</span><span>{label}</span></li>)}</ul>
          <dl className="kv">
            <dt>Where</dt><dd>{[r.location, r.country].filter(Boolean).join(", ")}</dd>
            <dt>Length</dt><dd>{r.days} days · {r.level}</dd>
            <dt>Booking</dt><dd>{r.booking_mode} · deposit {r.deposit_percent}% · balance {r.balance_due_days} days before</dd>
            <dt>Cancellation</dt><dd>{POLICY_LABEL[r.cancellation_policy]}: {policySummary(r.cancellation_policy, r.free_cancel_days)}</dd>
            <dt>Rooms</dt><dd>{r.rooms.map((x) => `${x.name} ${money(x.price, r.currency)}`).join(" · ") || "—"}</dd>
            <dt>Dates</dt><dd>{r.dates.map((d) => `${dateRange(d.start_date, d.end_date)} (${d.spaces})`).join(" · ") || "—"}</dd>
          </dl>
        </div>
        <form action={reviewRetreat} className="panel mod-actions">
          <h2>Decision</h2>
          <input type="hidden" name="id" value={r.id} />
          <div className="fld"><label htmlFor="note">Note to the host</label><textarea id="note" name="note" defaultValue={r.moderation_note ?? ""} placeholder="Required for changes or rejection. Be specific: what to change and why." /></div>
          <button className="btn btn-primary" name="decision" value="approved">Approve and publish</button>
          <button className="btn btn-outline" name="decision" value="changes_requested">Ask for changes</button>
          <button className="btn btn-outline" name="decision" value="rejected" style={{ color: "#a3431f" }}>Reject</button>
        </form>
      </div>
      <div className="panel mt-2">
        <h2>Content</h2>
        {r.images.length > 0 && <div className="photo-grid" style={{ marginBottom: 16 }}>{r.images.map((u) => <figure key={u}><img src={u} alt="" /></figure>)}</div>}
        {r.summary && <p><b>{r.summary}</b></p>}
        <div className="r-desc"><p>{r.description}</p></div>
        {r.includes.length > 0 && <><h3>Included</h3><ul>{r.includes.map((i) => <li key={i}>{i}</li>)}</ul></>}
      </div>
      {history && history.length > 0 && (
        <div className="panel mt-2"><h2>History</h2><ul className="timeline">{history.map((h, i) => <li key={i}><span>{h.action.replace("_", " ")}{h.note ? `: ${h.note}` : ""}</span><span className="muted">{(h.moderator as unknown as { full_name: string | null; email: string } | null)?.full_name ?? ""} · {new Date(h.created_at).toLocaleDateString("en-GB")}</span></li>)}</ul></div>
      )}
    </ModShell>
  );
}
