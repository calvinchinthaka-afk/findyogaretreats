import { TEMPLATES } from "@/lib/schedule.ts";
import type { ScheduleDay } from "@/lib/types";

const ICON: Record<string, string> = { yoga: "🧘", meal: "🍲", activity: "✦", free: "☀", travel: "➜" };

/** One schedule, rendered for screen, print (A4 folded in two or three) or an A5 booklet. */
export function ScheduleView({ title, dates, days, welcome, template, venue, format = "screen" }: {
  title: string; dates: string; days: ScheduleDay[]; welcome: string | null; template: string;
  venue: { name: string; wifi: string | null; house_rules: string | null; timezone: string } | null; format?: "screen" | "fold2" | "fold3" | "booklet";
}) {
  const c = TEMPLATES[template]?.colours ?? TEMPLATES.classic.colours;
  return (
    <div className={`sched sched-${format}`} style={{ ["--s-ink" as string]: c.ink, ["--s-accent" as string]: c.accent, ["--s-paper" as string]: c.paper }}>
      <section className="sched-cover">
        <p className="sched-eyebrow">Your retreat schedule</p>
        <h1>{title}</h1>
        <p>{dates}{venue ? ` · ${venue.name}` : ""}</p>
        {welcome && <p className="sched-welcome">{welcome}</p>}
      </section>
      {days.map((d, i) => (
        <section key={i} className="sched-day">
          <h2>{d.title}</h2>
          <ul>{d.items.map((it, j) => <li key={j}><span className="t">{it.time}</span><span className="k" aria-hidden="true">{ICON[it.kind] ?? "•"}</span><span><b>{it.title}</b>{it.note ? <small> · {it.note}</small> : null}</span></li>)}</ul>
        </section>
      ))}
      {venue && (venue.wifi || venue.house_rules) && (
        <section className="sched-day"><h2>Good to know</h2>
          {venue.wifi && <p><b>Wi-fi:</b> {venue.wifi}</p>}
          {venue.house_rules && <p style={{ whiteSpace: "pre-line" }}><b>House rules:</b> {venue.house_rules}</p>}
          <p className="small">All times are local ({venue.timezone}).</p>
        </section>
      )}
      <p className="sched-mark">Made with FindYogaRetreats</p>
    </div>
  );
}
