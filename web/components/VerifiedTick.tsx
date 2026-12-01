import { Icon } from "./Icon";
import { BadgeIcon } from "./VerifiedBadge";

const LABEL: Record<string, string> = {
  id: "Identity checked by Stripe", bank: "Bank account checked by Stripe", certificate: "Teaching certificates checked against the register",
  insurance: "Public liability insurance seen", venue_call: "Video call with a walk-through of the venue",
};

/** Our own verified badge. Tapping it shows exactly what we checked. */
export function VerifiedTick({ checks, isNew, sample }: { checks: { type: string; checked_at: string | null }[]; isNew?: boolean; sample?: boolean }) {
  if (sample) return <span className="badge">Example host</span>;
  return (
    <span className="row" style={{ gap: 6 }}>
      {checks.length > 0 && (
        <details className="verified-tick">
          <summary><BadgeIcon title="Verified host" /> Verified host</summary>
          <div className="tick-pop">
            <b>What we checked</b>
            <ul>{checks.map((c) => <li key={c.type}>✓ {LABEL[c.type] ?? c.type}{c.checked_at ? <small> · {new Date(c.checked_at).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</small> : null}</li>)}</ul>
            <a href="/how-it-works" className="small">How we verify hosts</a>
          </div>
        </details>
      )}
      {isNew && <span className="badge amber">New</span>}
    </span>
  );
}
