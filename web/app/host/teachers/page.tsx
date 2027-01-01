import { photo, THUMB } from "@/lib/photo.ts";
import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { Icon } from "@/components/Icon";
import { TeacherFields } from "@/components/TeacherFields";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { invitationsFor } from "@/lib/team-teachers";
import { answerInvitation, leaveRetreat, removeTeamTeacher, saveTeamTeacher } from "@/app/actions/teachers";
import type { Teacher } from "@/lib/types";
import { heard } from "@/lib/say.ts";

export const metadata = { title: "Teachers | FindYogaRetreats", robots: { index: false } };
const SAVED: Record<string, string> = { "1": "Saved.", yes: "You’re now shown on that retreat, and it’s on your teacher page.", no: "Done. You won’t be shown on that retreat.", left: "You’re no longer shown on that retreat.", removed: "That teacher page has been removed." };

type Link = { teacher_id: string; retreat: { id: string; title: string; slug: string; status: string; host_id: string } };

export default async function HostTeachers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/teachers");
  const sp = await searchParams;
  const db = admin();
  const [{ data }, invites, { data: retreats }] = await Promise.all([
    db.from("teachers").select("*").or(`host_id.eq.${v.host.id},user_id.eq.${v.id}`).order("created_at"),
    invitationsFor(v.id),
    db.from("retreats").select("images").eq("host_id", v.host.id),
  ]);
  const teachers = (data ?? []) as Teacher[];
  const editing = teachers.find((t) => t.id === sp.edit && !t.user_id);
  const form = !!sp.new || !!editing;
  const { data: links } = teachers.length ? await db.from("retreat_teachers").select("teacher_id, retreat:retreats(id, title, slug, status, host_id)").in("teacher_id", teachers.map((t) => t.id)).eq("status", "accepted") : { data: [] };
  const on = ((links ?? []) as unknown as Link[]).filter((l) => l.retreat.status !== "archived");
  const gallery = [...new Set((retreats ?? []).flatMap((r) => (r.images ?? []) as string[]))];
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/teachers" area="host" />
        <main>
          <div className="pane-head"><div><h1>{editing ? editing.display_name : form ? "Add a teacher" : "Teachers"}</h1></div>{form ? <a className="btn btn-outline btn-sm" href="/host/teachers">All teachers</a> : <a className="btn btn-primary btn-sm" href="/host/teachers?new=1"><Icon name="plus" /> Add a teacher</a>}</div>
          {sp.saved && <p className="notice" role="status">{SAVED[sp.saved] ?? "Saved."}</p>}
          {sp.error && <p className="notice error" role="alert">{heard(sp.error)}</p>}
          {form ? (<>
            <form action={saveTeamTeacher} className="panel stack" style={{ maxWidth: 720 }}>
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <p className="muted" style={{ margin: 0 }}>For a teacher who works with you and doesn’t have their own account here. They get a page in Find a teacher once your own checks are complete.</p>
              <TeacherFields t={editing} userId={v.id} gallery={gallery} own={false} />
              <label className="check"><input type="checkbox" name="permission" required defaultChecked={!!editing} /> This teacher has agreed to have this page, and to the photos and details on it</label>
              <button className="btn btn-dark" type="submit" style={{ justifySelf: "start" }}>Save teacher page</button>
            </form>
            {editing && <details className="panel mt-2" style={{ maxWidth: 720 }}><summary>Remove this page</summary>
              <form action={removeTeamTeacher} className="stack mt-1"><input type="hidden" name="id" value={editing.id} /><p className="muted" style={{ margin: 0 }}>This deletes {editing.display_name}’s page and takes them off your retreats. It can’t be undone.</p>
                <label className="check"><input type="checkbox" name="confirm" required /> Yes, remove this page</label><button className="btn btn-outline" style={{ justifySelf: "start" }}>Remove</button></form></details>}
          </>) : (<>
            {invites.length > 0 && <section className="panel" style={{ marginBottom: 20 }}><h2>Invitations</h2>{invites.map((x) => (
              <div key={x.retreat_id} className="invite-row"><div><b>{x.retreat.title}</b><small>{x.retreat.host.name} would like to show you as a teacher on this retreat.</small></div>
                <form action={answerInvitation} className="row"><input type="hidden" name="retreat_id" value={x.retreat_id} /><input type="hidden" name="teacher_id" value={x.teacher_id} />{x.retreat.status === "live" && <a className="btn btn-outline btn-sm" href={`/retreats/${x.retreat.slug}`} target="_blank">See it</a>}<button className="btn btn-dark btn-sm" name="answer" value="yes">Yes, add me</button><button className="btn btn-outline btn-sm" name="answer" value="no">No, thanks</button></form></div>))}</section>}
            <p className="muted">Give every teacher their own page, then tick who teaches each retreat on its “Team” step. Guests can then go from teacher to retreat and back.</p>
            {teachers.length ? teachers.map((t) => { const mine = t.user_id === v.id, his = on.filter((l) => l.teacher_id === t.id); return (
              <article key={t.id} className="panel team-page">
                {t.photo_url ? <img {...photo(t.photo_url, THUMB)} alt="" /> : <span className="av" aria-hidden="true">{t.display_name.charAt(0)}</span>}
                <div><h2>{t.display_name}{mine ? " (you)" : ""}</h2><p className="small muted">{t.styles.join(", ") || "No styles yet"}</p>
                  {his.length ? <ul className="link-list">{his.map((l) => <li key={l.retreat.id}><a href={l.retreat.host_id === v.host.id ? `/host/retreats/${l.retreat.id}#step-team` : `/retreats/${l.retreat.slug}`}>{l.retreat.title}</a>{mine && l.retreat.host_id !== v.host.id && <form action={leaveRetreat}><input type="hidden" name="retreat_id" value={l.retreat.id} /><input type="hidden" name="teacher_id" value={t.id} /><button className="link-btn small" aria-label={`Take me off ${l.retreat.title}`}>Take me off</button></form>}</li>)}</ul> : <p className="small">Not on a retreat yet. <a href="/host/retreats" style={{ textDecoration: "underline" }}>Choose a retreat</a> and open “Team”.</p>}</div>
                <div className="row"><a className="btn btn-outline btn-sm" href={mine ? "/host/profile#teacher-page" : `/host/teachers?edit=${t.id}`} aria-label={`Edit ${t.display_name}`}>Edit</a><a className="btn btn-outline btn-sm" href={`/teachers/${t.slug}`} aria-label={`See ${t.display_name}’s page`}>See page</a></div>
              </article>); }) : <div className="empty"><div className="ico-circle"><Icon name="users" /></div><h2>No teacher pages yet</h2><p>People book teachers as much as places. Start with your own page, or add someone who works with you.</p><div className="row" style={{ justifyContent: "center" }}><a className="btn btn-dark" href="/host/profile#teacher-page">Make my page</a><a className="btn btn-outline" href="/host/teachers?new=1">Add a teacher</a></div></div>}
          </>)}
        </main>
      </div>
    </Shell>
  );
}
