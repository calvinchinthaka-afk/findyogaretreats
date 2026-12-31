import { isAdmin, staffAreas, type Viewer } from "@/lib/auth";
import type { ActivityRow } from "@/lib/activity-data";
import { clock, dayName, linkFor, sentence, type Change } from "@/lib/activity.ts";
import { opens } from "@/lib/staff.ts";

const ROLE = { admin: "Admin", moderator: "Moderator", host: "Host", teacher: "Teacher" } as const;

function Changes({ list }: { list: Change[] }) {
  return (
    <ul className="act-changes">
      {list.map((c, i) => (
        <li key={i}><b>{c.what}</b>
          {c.from ? <span className="was"><span className="visually-hidden">Before: </span>{c.from}</span> : null}
          <span className="now"><span className="visually-hidden">After: </span>{c.to || (c.from ? "Removed" : "Empty")}</span>
        </li>
      ))}
    </ul>
  );
}

/** The activity log, one line per action, under a heading for each day. */
export function ActivityList({ viewer, rows, host }: { viewer: Viewer; rows: ActivityRow[]; host?: boolean }) {
  if (!rows.length) return <p className="muted">Nothing recorded yet.</p>;
  const boss = isAdmin(viewer), areas = staffAreas(viewer);
  const days: { day: string; rows: ActivityRow[] }[] = [];
  for (const r of rows) {
    const day = dayName(r.last_at);
    if (days.at(-1)?.day !== day) days.push({ day, rows: [] });
    days.at(-1)!.rows.push(r);
  }
  return (
    <div className="activity">
      {days.map((d) => (
        <section key={d.day}>
          <h3>{d.day}</h3>
          <ol>
            {d.rows.map((r) => {
              const { did, name } = sentence(r), link = linkFor(r), role = r.actor_role!;
              const person = [r.person?.first_name, r.person?.last_name].filter(Boolean).join(" ") || r.person?.email || "Closed account";
              const who = role === "host" ? r.host?.name ?? person : person;
              const changes = r.changes ?? [], text = name || (link ? "Open" : "");
              const from = clock(r.created_at), to = clock(r.last_at);
              return (
                <li key={r.id}>
                  <time dateTime={r.last_at}>{to}</time>
                  <div>
                    <p><b>{who}</b> <span className={`badge${role === "admin" ? " dark" : role === "moderator" ? " green" : ""}`}>{ROLE[role]}</span></p>
                    <p>{did} {text && (link && opens(link, areas, boss) ? <a href={link}>{text}</a> : name && <span>{name}</span>)}</p>
                    {!host && role !== "host" && r.host && r.entity !== "host" && <p className="small muted">Host: {r.host.name}</p>}
                    {r.note && <p className="small act-note">{r.note}</p>}
                    {changes.length > 0 && (changes.length <= 2 ? <Changes list={changes} /> : <details><summary>See the {changes.length} changes</summary><Changes list={changes} /></details>)}
                    {from !== to && <p className="small muted">Several saves between {from} and {to}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
