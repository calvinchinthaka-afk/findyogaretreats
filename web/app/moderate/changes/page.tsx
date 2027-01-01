import { ActivityList } from "@/components/ActivityList";
import { ModShell } from "@/components/ModShell";
import { RuleGroups } from "@/components/ModRules";
import { requireArea } from "@/lib/auth";
import { changesToCheck } from "@/lib/change-data";
import { checkChanges } from "@/app/actions/changes";

export const metadata = { title: "Host changes to check | FindYogaRetreats", robots: { index: false } };
const HOSTS = 10, ROWS = 20;

export default async function ModChanges({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireArea("hosts");
  const sp = await searchParams, all = [...(await changesToCheck())];
  return (
    <ModShell viewer={v} current="/moderate/changes">
      <div className="dash-top"><h1>Host changes to check</h1></div>
      <p className="muted">Everything hosts and teachers have added or changed: rooms, dates, prices, teacher pages, videos, venues and profiles. New listings and changes to their words or photos wait in the <a href="/moderate" style={{ textDecoration: "underline" }}>review queue</a> and go live only when you approve them.</p>
      {sp.done && <p className="notice" role="status">Checked. Thank you.</p>}
      {sp.error && <p className="notice error" role="alert">{sp.error === "own" ? "This is your own host account, so someone else on the team has to check it." : "That host has changed something else, or someone has already checked them. Here’s the latest list."}</p>}
      <div className="panel"><RuleGroups groups={["host", "teacher", "doubt"]} folded /></div>
      {all.length ? all.slice(0, HOSTS).map(([id, rows]) => (
        <section key={id} className="panel mt-2 stack">
          <h2 style={{ margin: 0 }}><a href={`/moderate/hosts/${id}`}>{rows[0].host?.name ?? "A host"}</a></h2>
          <ActivityList viewer={v} rows={rows.slice(0, ROWS)} host />
          {rows.length > ROWS && <p className="small"><a href={`/moderate/activity?person=h:${id}&when=year`} style={{ textDecoration: "underline" }}>See {rows.length - ROWS} older changes</a></p>}
          <form action={checkChanges} className="stack">
            <input type="hidden" name="host_id" value={id} /><input type="hidden" name="upto" value={rows[0].last_at} />
            <div className="fld"><label htmlFor={`note-${id}`}>Note for the activity log (optional)</label><input className="input" id={`note-${id}`} name="note" maxLength={500} /></div>
            <button className="btn btn-dark" style={{ justifySelf: "start" }}>I’ve checked these</button>
          </form>
        </section>
      )) : <div className="panel mt-2"><p className="muted" style={{ margin: 0 }}>Nothing waiting. New changes will show here.</p></div>}
      {all.length > HOSTS && <p className="muted mt-2">{all.length - HOSTS} more hosts after these.</p>}
    </ModShell>
  );
}
