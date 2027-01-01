import { photo, CARD } from "@/lib/photo.ts";
import { Icon } from "./Icon";
import { SaveButton } from "./SaveButton";
import { fromPrice, TYPE_LABEL, type RetreatWithParts } from "@/lib/retreats";
import { money, POLICY_LABEL } from "@/lib/format";
import { policySummary } from "@/lib/policy.ts";
import { About } from "./Currency";

export const FALLBACK_IMG = "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=800&q=70";

export function RetreatCard({ r, compare, fits }: { r: RetreatWithParts; compare?: boolean; fits?: string[] }) {
  const price = fromPrice(r);
  const cheapest = r.dates.find((d) => d.price_pp_pence === price);
  const next = r.dates[0];
  return (
    <article className="card" data-id={r.id}>
      <div className="card-media">
        <img loading="lazy" {...photo(r.images[0] || FALLBACK_IMG, CARD, "4:3")} alt={r.title} />
        {r.host.trust_status === "new" && !r.is_sample ? <span className="card-badge">New host</span> : r.types[0] ? <span className="card-badge">{TYPE_LABEL[r.types[0]]}</span> : null}
        <SaveButton id={r.id} name={r.title} round />
      </div>
      <div className="card-body">
        <div className="card-meta">
          <span className="loc"><Icon name="pin" /> {[r.location, r.country].filter(Boolean).join(", ")}</span>
          {next && <span className="small muted">Next: {new Date(next.start_date + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</span>}
        </div>
        <h3><a href={`/retreats/${r.slug}`}>{r.title}</a></h3>
        {fits && fits.length > 0 && <div className="row" style={{ gap: 6 }}>{fits.map((x) => <span key={x} className="badge green">{x}</span>)}</div>}
        {r.inclusions.length > 0 && <div className="inclusions">{r.inclusions.slice(0, 3).map((i) => <span key={i}>{i}</span>)}</div>}
        <p className={`policy${r.cancellation_policy === "flexible" ? "" : " is-flex"}`}>
          <Icon name={r.cancellation_policy === "flexible" ? "check" : "calendar"} /> {POLICY_LABEL[r.cancellation_policy]} <small>· {policySummary(r.cancellation_policy)}</small>
        </p>
        <div className="card-foot">
          <div className="price"><small>{r.days} days · from</small><strong>{price ? money(price) : "—"} <span>/ person</span></strong><About pence={price} /></div>
          {cheapest && <div className="deposit">Deposit today <b>{money(cheapest.deposit_pp_pence)}</b><br />{r.balance_rule === "on_arrival" ? "rest on arrival" : "rest 30 days before"}</div>}
        </div>
        {compare && <label className="compare-tick"><input type="checkbox" name="ids" value={r.id} form="compareForm" /> Compare</label>}
      </div>
    </article>
  );
}
