import { redirect } from "next/navigation";
import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { requireModerator } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { getRetreatById, TYPE_LABEL } from "@/lib/retreats";
import { reviewVersion } from "@/app/actions/moderate";
import { dateRange, money, POLICY_LABEL } from "@/lib/format";
import type { RetreatContent, RetreatVersion } from "@/lib/types";

export const metadata = { title: "Review listing | FindYogaRetreats", robots: { index: false } };

const FIELDS: [keyof RetreatContent, string][] = [
  ["title", "Title"], ["summary", "Summary"], ["location", "Town"], ["country", "Country"], ["days", "Days"], ["level", "Level"], ["styles", "Styles"],
  ["types", "Types"], ["inclusions", "Included"], ["cancellation_policy", "Cancellation"], ["balance_rule", "Balance"], ["description", "Description"], ["images", "Photos"],
];
const show = (k: keyof RetreatContent, val: unknown) => {
  if (Array.isArray(val)) return k === "types" ? val.map((t) => TYPE_LABEL[t] ?? t).join(", ") : k === "images" ? `${val.length} photos` : val.join(", ");
  if (k === "cancellation_policy") return POLICY_LABEL[val as "flexible"];
  return String(val ?? "—");
};

export default async function ReviewRetreat({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const { id } = await params;
  const sp = await searchParams;
  const r = await getRetreatById(id);
  if (!r) redirect("/moderate");
  const db = admin();
  const { data: versions } = await db.from("retreat_versions").select("*").eq("retreat_id", id).order("created_at", { ascending: false });
  const list = (versions ?? []) as RetreatVersion[];
  const ver = list.find((x) => x.id === sp.version) ?? list.find((x) => x.status === "in_review") ?? list[0];
  const live = r.published_version_id ? (r as unknown as RetreatContent) : null;
  const { data: history } = await db.from("moderation_log").select("action, note, created_at").eq("entity", "retreat").eq("entity_id", id).order("created_at", { ascending: false }).limit(20);
  return (
    <ModShell viewer={v} current="/moderate/retreats">
      <div className="pane-head"><div><p className="eyebrow" style={{ marginBottom: 4 }}><a href={`/moderate/hosts/${r.host_id}`}>{r.host.name}</a> · host {r.host.verification_status}</p><h1>{ver?.content.title ?? r.title}</h1>
        <div className="status-line"><StatusBadge status={r.status} />{ver && <StatusBadge status={ver.status} />}<a href={`/retreats/${r.slug}`} target="_blank" style={{ textDecoration: "underline" }}>Guest page</a></div></div></div>
      {sp.error === "note" && <p className="notice error">Please write a note telling the host what to change.</p>}
      {sp.error === "unverified" && <p className="notice error">The host isn’t verified yet. Finish their checks first.</p>}
      {ver && ver.scan_flags.length > 0 && <p className="notice warn"><b>Automatic flags:</b> {ver.scan_flags.map((f) => `${f.kind} “${f.match}” in ${f.field}`).join(" · ")}</p>}
      {ver ? (
        <div className="dash-grid">
          <div className="panel">
            <h2>{live ? "Changes against the live version" : "New listing"}</h2>
            <div className="table-wrap"><table className="data-table diff">
              <thead><tr><th></th>{live && <th>Live now</th>}<th>Submitted</th></tr></thead>
              <tbody>{FIELDS.map(([k, label]) => {
                const a = live ? show(k, live[k]) : null, b = show(k, ver.content[k]);
                const changed = live && a !== b;
                return <tr key={k} className={changed ? "changed" : undefined}><th>{label}</th>{live && <td>{k === "description" ? <small>{a}</small> : a}</td>}<td>{k === "description" ? <small style={{ whiteSpace: "pre-line" }}>{b}</small> : b}</td></tr>;
              })}</tbody>
            </table></div>
            {ver.content.images.length > 0 && <div className="photo-grid mt-1">{ver.content.images.map((u) => <figure key={u}><img src={u} alt="" /></figure>)}</div>}
            <p className="small muted mt-1">Check photos: real venue, no stock, logos, watermarks, text, QR codes or contact details.</p>
          </div>
          {ver.status === "in_review" ? (
            <form action={reviewVersion} className="panel mod-actions">
              <h2>Decision</h2>
              <input type="hidden" name="version_id" value={ver.id} />
              <div className="fld"><label htmlFor="note">Note to the host</label><textarea id="note" name="note" placeholder="Required for changes or rejection: what to change and why." /></div>
              <button className="btn btn-primary" name="decision" value="approve">Approve and publish</button>
              <button className="btn btn-outline" name="decision" value="changes">Changes needed</button>
              <button className="btn btn-outline" name="decision" value="reject" style={{ color: "#a3431f" }}>Reject</button>
            </form>
          ) : <div className="panel"><p className="muted">This version is {ver.status.replace("_", " ")}.{ver.note ? ` Note: ${ver.note}` : ""}</p></div>}
        </div>
      ) : <p className="muted">No versions submitted.</p>}
      <div className="panel mt-2">
        <h2>Dates and prices (live, not moderated)</h2>
        <ul className="timeline">{r.dates.map((d) => <li key={d.id}><span>{dateRange(d.start_date, d.end_date)} · {d.status}</span><b>{money(d.price_pp_pence)} pp · deposit {money(d.deposit_pp_pence)} · {d.spots_left}/{d.capacity} left</b></li>)}</ul>
      </div>
      {list.length > 1 && <div className="panel mt-2"><h2>Versions</h2><ul className="timeline">{list.map((x) => <li key={x.id}><a href={`?version=${x.id}`}>{new Date(x.created_at).toLocaleString("en-GB")}</a><StatusBadge status={x.status} /></li>)}</ul></div>}
      {(history ?? []).length > 0 && <div className="panel mt-2"><h2>History</h2><ul className="timeline">{(history ?? []).map((h, i) => <li key={i}><span>{h.action}{h.note ? `: ${h.note}` : ""}</span><span className="muted">{new Date(h.created_at).toLocaleDateString("en-GB")}</span></li>)}</ul></div>}
    </ModShell>
  );
}
