import { GRID, photo } from "@/lib/photo.ts";
import { redirect } from "next/navigation";
import { RuleTicks } from "@/components/ModRules";
import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { requireArea } from "@/lib/auth";
import { ActivityList } from "@/components/ActivityList";
import { findActivity } from "@/lib/activity-data";
import { admin } from "@/lib/supabase/server";
import { getRetreatById, TYPE_LABEL } from "@/lib/retreats";
import { reviewVersion, manageListing } from "@/app/actions/moderate";
import { autoReview, REVIEW_FIELDS, type ReviewItem } from "@/lib/listing-review";
import { dateRange, money, POLICY_LABEL, today } from "@/lib/format";
import { detailsRows } from "@/lib/retreat-details";
import { listingScore } from "@/lib/listing-score.ts";
import { isPublished } from "@/lib/retreat-form.ts";
import type { RetreatContent, RetreatVersion } from "@/lib/types";

export const metadata = { title: "Review listing | FindYogaRetreats", robots: { index: false } };

const FIELDS: [keyof RetreatContent, string][] = [
  ["title", "Title"], ["summary", "Summary"], ["location", "Town"], ["country", "Country"], ["days", "Days"], ["level", "Level"], ["styles", "Styles"],
  ["types", "Types"], ["inclusions", "Included"], ["cancellation_policy", "Cancellation"], ["balance_rule", "Balance"], ["description", "Description"], ["images", "Photos"],
];
const show = (k: keyof RetreatContent, val: unknown) => {
  if (Array.isArray(val)) return k === "types" ? val.map((t) => TYPE_LABEL[t] ?? t).join(", ") : k === "images" ? `${val.length} photos` : val.join(", ");
  if (k === "cancellation_policy") return POLICY_LABEL[val as "flexible"];
  if (k === "balance_rule") return val === "on_arrival" ? "Paid to the host on arrival" : "Paid to us 30 days before";
  return String(val ?? "—");
};

export default async function ReviewRetreat({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireArea("retreats");
  const { id } = await params;
  const sp = await searchParams;
  const r = await getRetreatById(id);
  if (!r) redirect("/moderate");
  const db = admin();
  const [{ data: versions }, { data: linked }] = await Promise.all([
    db.from("retreat_versions").select("*").eq("retreat_id", id).order("created_at", { ascending: false }),
    db.from("retreat_teachers").select("status, teacher:teachers(slug, display_name, user_id)").eq("retreat_id", id),
  ]);
  const teachers = (linked ?? []) as unknown as { status: string; teacher: { slug: string; display_name: string; user_id: string | null } }[];
  const list = (versions ?? []) as RetreatVersion[];
  const ver = list.find((x) => x.id === sp.version) ?? list.find((x) => x.status === "in_review") ?? list[0];
  const detailsNow = Object.fromEntries(detailsRows(r.details ?? {})), detailsNew = Object.fromEntries(detailsRows(ver?.content.details ?? {}));
  const detailKeys = [...new Set([...Object.keys(detailsNew), ...(isPublished(r) ? Object.keys(detailsNow) : [])])];
  const score = listingScore(ver?.content ?? r, { rooms: r.room_options.filter((o) => o.active), upcomingDates: r.dates.length }).score;
  const nd = ver?.content.details ?? {};
  const extraPhotos = [...new Map([...(nd.team ?? []).map((t) => [t.photo, t.name]), ...(nd.food_photos ?? []).map((u) => [u, "Food"]), ...(nd.program ?? []).map((x) => [x.photo, x.title])].filter((x): x is [string, string] => !!x[0]))];
  const soon = r.dates.filter((d) => d.start_date > today());
  const live = isPublished(r) ? (r as unknown as RetreatContent) : null;
  const history = await findActivity(v, { item: id }, { size: 20 });
  return (
    <ModShell viewer={v} current="/moderate/retreats">
      <div className="pane-head"><div><p className="eyebrow" style={{ marginBottom: 4 }}><a href={`/moderate/hosts/${r.host_id}`}>{r.host.name}</a> · host {r.host.verification_status}</p><h1>{ver?.content.title ?? r.title}</h1>
        <div className="status-line"><StatusBadge status={r.status} />{ver && ver.status !== r.status && <StatusBadge status={ver.status} />}<a href={`/retreats/${r.slug}`} target="_blank" style={{ textDecoration: "underline" }}>Guest page</a><span>Listing score {score}/100</span>{r.price_check_url && <a href={r.price_check_url} target="_blank" rel="noopener noreferrer nofollow" style={{ textDecoration: "underline" }}>Check the host’s own price</a>}</div></div></div>
      {sp.done && <p className="notice">{({ remarks: "Remarks sent to the host. The listing stays live.", unpublish: "Unpublished. The host has the list of changes.", republish: "Live again.", delete: "Listing removed from the site." } as Record<string, string>)[sp.done] ?? "Done."}</p>}
      {sp.error === "own" && <p className="notice error">This is your own listing, so someone else on the team has to decide.</p>}
      {sp.error === "remarks" && <p className="notice error">Tick at least one thing to fix, or write a note.</p>}
      {sp.error === "confirm" && <p className="notice error">Tick the box to confirm you want to delete this listing.</p>}
      {sp.error === "bookings" && <p className="notice error">This retreat has bookings. Cancel or move them before deleting; you can unpublish it instead.</p>}
      {sp.error === "never" && <p className="notice error">This listing has never been approved, so there’s nothing to republish.</p>}
      {sp.error === "note" && <p className="notice error">Please write a note telling the host what to change.</p>}
      {sp.error === "changed" && <p className="notice error">The host changed this listing after you opened it, so nothing was decided. Please read the latest version below.</p>}
      {sp.error === "checks" && <p className="notice error">Tick every point on the list before you approve. If one isn’t right, choose “Changes needed”.</p>}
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
              {detailKeys.length > 0 && <tbody><tr><th colSpan={live ? 3 : 2}>Page details</th></tr>{detailKeys.map((k) => {
                const a = detailsNow[k] ?? "—", b = detailsNew[k] ?? "—";
                return <tr key={k} className={live && a !== b ? "changed" : undefined}><th>{k}</th>{live && <td><small style={{ whiteSpace: "pre-line" }}>{a}</small></td>}<td><small style={{ whiteSpace: "pre-line" }}>{b}</small></td></tr>;
              })}</tbody>}
            </table></div>
            {ver.content.images.length > 0 && <div className="photo-grid mt-1">{ver.content.images.map((u) => <figure key={u}><img {...photo(u, GRID, "4:3")} alt="" /></figure>)}</div>}
            {extraPhotos.length > 0 && <><h3 className="mt-2">Team, food and programme photos</h3><div className="photo-grid mt-1 plain">{extraPhotos.map(([u, what]) => <figure key={u}><img {...photo(u, GRID, "4:3")} alt={what} /></figure>)}</div></>}
            {nd.video_url && <p className="mt-2"><a href={nd.video_url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>Watch the video on this listing</a></p>}
            {teachers.length > 0 && <><h3 className="mt-2">Teachers linked to this retreat</h3><ul className="link-list">{teachers.map((x) => <li key={x.teacher.slug}><a href={`/teachers/${x.teacher.slug}`} target="_blank">{x.teacher.display_name}</a> <span className="small muted">{x.status === "invited" ? "asked, no answer yet" : x.teacher.user_id ? "their own page" : "page added by the host"}</span></li>)}</ul></>}
            <p className="small muted mt-1">Room photos are on the <a href="/moderate/pictures" style={{ textDecoration: "underline" }}>Pictures</a> page, because hosts can change them at any time.</p>
          </div>
          {ver.status === "in_review" && r.status !== "archived" ? (
            <form action={reviewVersion} className="panel mod-actions">
              <h2>Decision</h2>
              <input type="hidden" name="version_id" value={ver.id} /><input type="hidden" name="submitted_at" value={ver.submitted_at ?? ""} />
              <RuleTicks groups={["pictures", "listing"]} />
              <div className="fld"><label htmlFor="note">Note to the host</label><textarea id="note" name="note" placeholder="Required for changes or rejection: what to change and why." /></div>
              <button className="btn btn-primary" name="decision" value="approve">Approve and publish</button>
              <button className="btn btn-outline" name="decision" value="changes" formNoValidate>Changes needed</button>
              <button className="btn btn-outline" name="decision" value="reject" formNoValidate style={{ color: "#a3431f" }}>Reject</button>
            </form>
          ) : <div className="panel"><p className="muted">{r.status === "archived" ? "This listing has been removed." : `This version is ${ver.status.replace("_", " ")}.`}{ver.note ? ` Note: ${ver.note}` : ""}</p></div>}
        </div>
      ) : <p className="muted">No versions submitted.</p>}
      {(() => {
        const current = (r as unknown as { review_items?: ReviewItem[] }).review_items ?? [];
        const auto = autoReview(ver?.content ?? (r as unknown as RetreatContent));
        const pre = (k: string) => current.find((x) => x.field === k) ?? auto.find((x) => x.field === k);
        return (
          <form action={manageListing} className="panel mt-2 manage-listing">
            <h2>Manage this listing</h2>
            <p className="muted small">Tick what the host needs to fix and add a remark. <b>Suggested</b> remarks come from our automatic check; edit or untick them. The host sees this as a to-do list in their dashboard and by email.</p>
            <input type="hidden" name="retreat_id" value={r.id} />
            <div className="review-grid">
              {REVIEW_FIELDS.map(([k, label]) => {
                const it = pre(k as string);
                return (
                  <div key={k} className={`review-row${it ? " flagged" : ""}`}>
                    <label className="check"><input type="checkbox" name={`fix_${k}`} defaultChecked={!!it} /> <b>{label}</b>{it?.auto && !current.some((x) => x.field === k) && <span className="badge">Suggested</span>}</label>
                    <input className="input" name={`note_${k}`} defaultValue={it?.note ?? ""} placeholder={`What to change in the ${label.toLowerCase()}`} />
                  </div>
                );
              })}
            </div>
            <div className="fld mt-1"><label htmlFor="mnote">General note to the host</label><textarea id="mnote" name="note" defaultValue={r.review_note ?? ""} placeholder="Optional: anything else they should know." /></div>
            <div className="row mt-1" style={{ gap: 8, flexWrap: "wrap" }}>
              {r.status === "live" && <button className="btn btn-dark" name="decision" value="remarks">Send remarks, keep live</button>}
              {r.status === "live" && <button className="btn btn-outline" name="decision" value="unpublish">Unpublish and send back</button>}
              {r.status !== "live" && r.status !== "in_review" && <button className="btn btn-dark" name="decision" value="remarks">Send remarks to host</button>}
              {r.status !== "live" && r.published_version_id && <button className="btn btn-primary" name="decision" value="republish">Republish</button>}
            </div>
            <details className="mt-2"><summary className="small" style={{ cursor: "pointer", color: "#a3431f" }}>Delete this listing</summary>
              <p className="small muted">Removes it from the site for good (kept in our records). Not possible while it has bookings.</p>
              <label className="check small"><input type="checkbox" name="confirm" value="yes" /> Yes, delete “{r.title}”</label>
              <button className="btn btn-outline btn-sm mt-1" name="decision" value="delete" style={{ color: "#a3431f" }}>Delete listing</button>
            </details>
          </form>
        );
      })()}
      <div className="panel mt-2">
        <h2>Dates and prices (live, not moderated)</h2>
        <ul className="timeline">{soon.slice(0, 12).map((d) => <li key={d.id}><span>{dateRange(d.start_date, d.end_date)} · {d.status}</span><b>{money(d.price_pp_pence)} pp · deposit {money(d.deposit_pp_pence)} · {d.spots_left}/{d.capacity} left</b></li>)}</ul>
        {soon.length > 12 && <p className="small muted">And {soon.length - 12} more dates{r.booking_options?.open?.on ? ", from an open-all-year calendar" : ""}.</p>}
        {(r.booking_options?.extras ?? []).length > 0 && <p className="small"><b>Sold with the booking:</b> {r.booking_options!.extras!.map((x) => `${x.name} (${money(x.price_pence)} per ${x.per})`).join(", ")}</p>}
      </div>
      {list.length > 1 && <div className="panel mt-2"><h2>Versions</h2><ul className="timeline">{list.map((x) => <li key={x.id}><a href={`?version=${x.id}`}>{new Date(x.created_at).toLocaleString("en-GB")}</a><StatusBadge status={x.status} /></li>)}</ul></div>}
      {history.rows.length > 0 && <div className="panel mt-2"><h2>History</h2><ActivityList viewer={v} rows={history.rows} /></div>}
    </ModShell>
  );
}
