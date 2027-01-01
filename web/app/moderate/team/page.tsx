import { ModShell } from "@/components/ModShell";
import { requireAdmin } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { resetTwoStep, setRole } from "@/app/actions/moderate";
import { env } from "@/lib/env";
import { usableRoles } from "@/lib/demo.ts";
import { AREAS, accessText, areasOf } from "@/lib/staff.ts";
import { clock, dayName, dayStart } from "@/lib/activity.ts";
import { today } from "@/lib/format";

export const metadata = { title: "Team and access | FindYogaRetreats", robots: { index: false } };
const ERR: Record<string, string> = {
  nouser: "No account with that email. Ask them to create an account first.", self: "You can’t change your own access. Ask another admin.", demo: "The example admin can only change other example accounts.",
  areas: "Tick at least one area for a moderator.", save: "Couldn’t save. Please try again.",
};

/** Role and tick boxes. The boxes only matter for a moderator, so they hide when another role is chosen. */
function Access({ id, role, areas }: { id: string; role: "moderator" | "admin"; areas: readonly string[] }) {
  return (
    <>
      <div className="fld"><label htmlFor={`role-${id}`}>Access</label>
        <select id={`role-${id}`} name="role" defaultValue={role}><option value="moderator">Moderator: only the areas ticked</option><option value="admin">Admin: everything, including money and roles</option><option value="guest">No staff access</option></select></div>
      <fieldset className="staff-areas">
        <legend>What they can use</legend>
        {AREAS.map((a) => (
          <label key={a.key}><input type="checkbox" name="areas" value={a.key} defaultChecked={areas.includes(a.key)} /><span><b>{a.label}</b><small>{a.about}</small></span></label>
        ))}
      </fieldset>
    </>
  );
}

export default async function Team({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireAdmin();
  const sp = await searchParams, db = admin(), start = dayStart(today());
  const { data } = await db.from("profiles").select("id, email, first_name, last_name, roles, staff_areas").overlaps("roles", ["moderator", "admin"]).order("email");
  const team = await Promise.all((data ?? []).map(async (p) => {
    const mine = () => db.from("moderation_log").select("last_at", { count: "exact" }).eq("moderator_id", p.id).in("actor_role", ["admin", "moderator"]).order("last_at", { ascending: false }).limit(1);
    const [{ count }, { data: last }] = await Promise.all([mine().gte("last_at", start), mine()]);
    const roles = p.roles as string[];
    return { ...p, roles, name: [p.first_name, p.last_name].filter(Boolean).join(" ") || p.email, today: count ?? 0, last: last?.[0]?.last_at as string | undefined, off: usableRoles(p.email, roles, env.demoStaff).length < roles.length };
  }));
  return (
    <ModShell viewer={v} current="/moderate/team">
      <div className="dash-top"><h1>Team and access</h1></div>
      {sp.saved && <p className="notice">Saved.</p>}
      {sp.error && ERR[sp.error] && <p className="notice error">{ERR[sp.error]}</p>}
      <p className="muted">Everyone on the team signs in with a password and a code from their phone. Admins can use everything. Moderators only see the areas you tick, and only get emails about those areas{env.moderatorEmails.length ? `. ${env.moderatorEmails.join(", ")} also gets every staff email` : ""}.</p>
      <div className="team-list">
        {team.map((p) => (
          <section key={p.id} className="panel">
            <div className="team-head">
              <div><h2>{p.name}</h2><p className="small muted">{p.email}</p></div>
              <a className="btn btn-outline btn-sm" href={`/moderate/activity?person=s:${p.id}&when=month`}>See activity</a>
            </div>
            <dl className="kv">
              <dt>Access</dt><dd>{accessText(p.roles, p.staff_areas)}{p.off && <><br /><span className="small muted">Example account. Its staff access is switched off on this site.</span></>}</dd>
              <dt>Today</dt><dd>{p.today === 1 ? "1 action" : `${p.today} actions`}</dd>
              <dt>Last action</dt><dd>{p.last ? `${dayName(p.last)}, ${clock(p.last)}` : "Nothing recorded yet"}</dd>
            </dl>
            {p.id === v.id ? <p className="small muted">This is you. Another admin can change your access.</p> : (
              <details className="team-edit" open={sp.edit === p.id || undefined}>
                <summary>Change access</summary>
                <form action={setRole} className="stack">
                  <input type="hidden" name="email" value={p.email} />
                  <Access id={p.id} role={p.roles.includes("admin") ? "admin" : "moderator"} areas={areasOf(p.roles, p.staff_areas)} />
                  <div><button className="btn btn-dark" type="submit">Save access</button></div>
                </form>
                <form action={resetTwoStep} className="stack mt-2">
                  <input type="hidden" name="id" value={p.id} />
                  <p className="small muted" style={{ margin: 0 }}>Lost their phone? Check it’s really them first, by calling them. They’ll set up two-step login again when they next sign in.</p>
                  <div><button className="btn btn-outline btn-sm" type="submit">Reset two-step login</button></div>
                </form>
              </details>
            )}
          </section>
        ))}
      </div>
      <form action={setRole} className="panel stack mt-2 team-edit">
        <h2>Add someone</h2>
        <p className="small muted">They need their own account on the site first.</p>
        <div className="fld"><label htmlFor="em">Their account email</label><input id="em" name="email" type="email" autoComplete="off" required /></div>
        <Access id="new" role="moderator" areas={[]} />
        <div><button className="btn btn-dark" type="submit">Add to the team</button></div>
      </form>
    </ModShell>
  );
}
