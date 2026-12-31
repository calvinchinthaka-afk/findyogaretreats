import { ModShell } from "@/components/ModShell";
import { ActivityList } from "@/components/ActivityList";
import { isAdmin, requireModerator, staffCan } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { findActivity, type ActivityFilter } from "@/lib/activity-data";
import { dayEnd, dayStart, isDay, KEEP_MONTHS } from "@/lib/activity.ts";
import { addDays, today } from "@/lib/format";

export const metadata = { title: "Activity log | FindYogaRetreats", robots: { index: false } };
const WHEN = { today: "Today", yesterday: "Yesterday", week: "Last 7 days", month: "Last 30 days", year: `Last ${KEEP_MONTHS} months` } as const;
const SIZE = 50;
const isId = (x: string) => /^[0-9a-f-]{36}$/.test(x);

export default async function Activity({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const sp = await searchParams, boss = isAdmin(v), hostsToo = boss || staffCan(v, "hosts");
  const day = isDay(sp.day) ? sp.day : "", now = today();
  const when = (sp.when && sp.when in WHEN ? sp.when : "week") as keyof typeof WHEN;
  const person = sp.person ?? "", [kind, id = ""] = person.split(":");
  const f: ActivityFilter = day ? { from: dayStart(day), to: dayEnd(day) }
    : when === "yesterday" ? { from: dayStart(addDays(now, -1)), to: dayStart(now) }
    : when === "year" ? {} : { from: dayStart(addDays(now, when === "today" ? 0 : when === "week" ? -6 : -29)) };
  if (person === "staff" || person === "hosts") f.who = person;
  else if (kind === "s" && isId(id)) f.staff = id;
  else if (kind === "h" && isId(id)) f.host = id;
  const at = Math.max(0, Math.min(10_000, Math.floor(Number(sp.page) || 1) - 1));

  const db = admin();
  const [{ rows, total }, { data: staff }, { data: hosts }] = await Promise.all([
    findActivity(v, f, { size: SIZE, at }),
    boss ? db.from("profiles").select("id, first_name, last_name, email").overlaps("roles", ["moderator", "admin"]).order("email") : { data: null },
    hostsToo ? db.from("hosts").select("id, name").order("name").limit(1000) : { data: null },
  ]);
  const name = (p: { first_name: string | null; last_name: string | null; email: string }) => [p.first_name, p.last_name].filter(Boolean).join(" ") || p.email;
  const link = (n: number) => `/moderate/activity?${new URLSearchParams({ ...(person ? { person } : {}), ...(day ? { day } : { when }), ...(n > 1 ? { page: String(n) } : {}) })}`;
  const pages = Math.ceil(total / SIZE);
  return (
    <ModShell viewer={v} current="/moderate/activity">
      <div className="dash-top"><h1>{boss ? "Activity log" : "My activity"}</h1></div>
      <p className="muted">{boss ? "What staff and hosts have changed on the site, newest first." : hostsToo ? "What you have done on the staff pages. Choose a host to see what they have changed." : "What you have done on the staff pages, newest first."} We keep this for {KEEP_MONTHS} months. Times are UK time.</p>
      <form className="panel act-filter" method="get">
        {hostsToo && (
          <div className="fld"><label htmlFor="who">Who</label>
            <select id="who" name="person" defaultValue={person}>
              <option value="">{boss ? "Everyone" : "Me"}</option>
              {boss && <><option value="staff">All staff</option><option value="hosts">All hosts</option></>}
              {boss && <optgroup label="Staff">{(staff ?? []).map((p) => <option key={p.id} value={`s:${p.id}`}>{name(p)}</option>)}</optgroup>}
              <optgroup label="Hosts">{(hosts ?? []).map((h) => <option key={h.id} value={`h:${h.id}`}>{h.name}</option>)}</optgroup>
            </select>
          </div>
        )}
        <div className="fld"><label htmlFor="when">When</label><select id="when" name="when" defaultValue={when}>{Object.entries(WHEN).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div className="fld"><label htmlFor="day">Or one day</label><input id="day" name="day" type="date" defaultValue={day} max={now} /></div>
        <button className="btn btn-dark" type="submit">Show</button>
      </form>
      <div className="panel mt-2">
        <p className="small muted" role="status">{total === 1 ? "1 action" : `${total.toLocaleString("en-GB")} actions`}{pages > 1 ? `, page ${at + 1} of ${pages}` : ""}</p>
        {rows.length ? <ActivityList viewer={v} rows={rows} /> : <p>Nothing recorded for this choice. Try a longer time or someone else.</p>}
        {pages > 1 && <div className="row mt-2">{at > 0 && <a className="btn btn-outline btn-sm" href={link(at)}>Newer</a>}{at + 1 < pages && <a className="btn btn-outline btn-sm" href={link(at + 2)}>Older</a>}</div>}
      </div>
    </ModShell>
  );
}
