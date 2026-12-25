import { ModShell } from "@/components/ModShell";
import { requireModerator, isAdmin } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { setRole } from "@/app/actions/moderate";
import { env } from "@/lib/env";

export const metadata = { title: "Moderators | FindYogaRetreats", robots: { index: false } };
const ERR: Record<string, string> = { admin: "Only admins can change roles.", nouser: "No account with that email. Ask them to create an account first.", self: "You can’t change your own role.", demo: "The demo admin can only change other demo accounts." };

export default async function Team({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const sp = await searchParams;
  const { data } = await admin().from("profiles").select("id, email, first_name, last_name, roles").overlaps("roles", ["moderator", "admin"]).order("email");
  return (
    <ModShell viewer={v} current="/moderate/team">
      <div className="dash-top"><h1>Moderators</h1></div>
      {sp.saved && <p className="notice">Saved.</p>}
      {sp.error && <p className="notice error">{ERR[sp.error]}</p>}
      <div className="panel">
        <p className="muted">Everyone here gets an email when a host or retreat needs review{env.moderatorEmails.length ? `, as do ${env.moderatorEmails.join(", ")}` : ""}.</p>
        <ul className="timeline">{(data ?? []).map((p) => <li key={p.id}><span>{[p.first_name, p.last_name].filter(Boolean).join(" ")} {p.email}</span><b>{(p.roles as string[]).filter((r) => r === "admin" || r === "moderator").join(", ")}</b></li>)}</ul>
      </div>
      {isAdmin(v) && (
        <form action={setRole} className="panel stack mt-2" style={{ maxWidth: 560 }}>
          <h2>Add or remove a moderator</h2>
          <div className="fld"><label htmlFor="em">Their account email</label><input id="em" name="email" type="email" required /></div>
          <div className="fld"><label htmlFor="role">Role</label><select id="role" name="role"><option value="moderator">Moderator</option><option value="admin">Admin (can manage moderators)</option><option value="guest">Remove moderator rights</option></select></div>
          <button className="btn btn-dark" type="submit">Save</button>
        </form>
      )}
    </ModShell>
  );
}
