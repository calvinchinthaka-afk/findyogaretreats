import { listingScore } from "@/lib/listing-score.ts";
import type { RetreatContent } from "@/lib/types";
import type { RetreatWithParts } from "@/lib/retreats";

/** How complete a listing is, with the most valuable things to add first. */
export function ListingScore({ r, content }: { r: RetreatWithParts; content: Partial<RetreatContent> }) {
  const today = new Date().toISOString().slice(0, 10);
  const { score, items } = listingScore(content, { rooms: r.room_options.filter((o) => o.active), upcomingDates: r.dates.filter((d) => d.start_date > today && d.status === "open").length });
  const todo = items.filter((i) => !i.done).sort((a, b) => b.points - a.points);
  return (
    <section className="panel listing-score" aria-labelledby="scoreTitle">
      <div className="row between"><h2 id="scoreTitle" style={{ margin: 0 }}>Listing score</h2><strong className="score-num">{score}<small> / 100</small></strong></div>
      <div className="score-bar" role="img" aria-label={`${score} out of 100`}><i style={{ width: `${score}%` }} /></div>
      {todo.length ? (
        <>
          <p className="small muted" style={{ margin: "12px 0 0" }}>Start at the top: these add the most.</p>
          <ul className="score-list">{todo.slice(0, 5).map((i) => <li key={i.key}><a href={i.href}>{i.label}</a><span>{i.why}</span><b>+{i.points}</b></li>)}</ul>
          {todo.length > 5 && <details className="small"><summary>{todo.length - 5} more</summary><ul className="score-list">{todo.slice(5).map((i) => <li key={i.key}><a href={i.href}>{i.label}</a><span>{i.why}</span><b>+{i.points}</b></li>)}</ul></details>}
        </>
      ) : <p className="small" style={{ margin: "12px 0 0" }}>Everything guests look for is here.</p>}
    </section>
  );
}
