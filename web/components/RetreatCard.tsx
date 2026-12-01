import { Icon } from "./Icon";
import { fromPrice, type RetreatWithParts } from "@/lib/retreats";
import { money, POLICY_LABEL } from "@/lib/format";
import { policySummary } from "@/lib/policy";

const FALLBACK_IMG = "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=800&q=70";

export function RetreatCard({ r }: { r: RetreatWithParts }) {
  const price = fromPrice(r);
  const deposit = price ? Math.round((price * r.deposit_percent) / 100) : null;
  const next = r.dates[0];
  return (
    <article className="card" data-id={r.id} data-price={price ? price / 100 : undefined}>
      <div className="card-media">
        <img loading="lazy" src={r.images[0] || FALLBACK_IMG} alt={r.title} />
        {r.booking_mode === "instant" && <span className="card-badge">Instant booking</span>}
      </div>
      <div className="card-body">
        <div className="card-meta">
          <span className="loc"><Icon name="pin" /> {[r.location, r.country].filter(Boolean).join(", ")}</span>
          {next && <span className="small muted">Next: {new Date(next.start_date + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</span>}
        </div>
        <h3><a href={`/retreats/${r.slug}`}>{r.title}</a></h3>
        {r.includes.length > 0 && <div className="inclusions">{r.includes.slice(0, 3).map((i) => <span key={i}>{i}</span>)}</div>}
        <p className={`policy${r.cancellation_policy === "free" ? "" : " is-flex"}`}>
          <Icon name={r.cancellation_policy === "free" ? "check" : "calendar"} /> {POLICY_LABEL[r.cancellation_policy]} <small>· {policySummary(r.cancellation_policy, r.free_cancel_days)}</small>
        </p>
        <div className="card-foot">
          <div className="price"><small>{r.days} days · from</small><strong>{price ? money(price, r.currency) : "—"} <span>/ person</span></strong></div>
          {deposit && r.deposit_percent < 100 && <div className="deposit">Deposit today <b>{money(deposit, r.currency)}</b><br />rest before arrival</div>}
        </div>
      </div>
    </article>
  );
}
