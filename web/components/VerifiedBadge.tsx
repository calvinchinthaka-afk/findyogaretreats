export type Check = { label: string; detail: string; ok: boolean };

const Tick = () => (
  <span className="vtick" aria-hidden="true">
    <svg viewBox="0 0 16 16"><path d="M3.5 8.4l2.9 2.9 6.1-6.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </span>
);

/** Green "Verified" tick. Click it to see exactly what we checked, and who with. */
export function VerifiedBadge({ name, checks, checkedOn }: { name: string; checks: Check[]; checkedOn?: string | null }) {
  if (!checks.some((c) => c.ok)) return null;
  return (
    <details className="vbadge">
      <summary aria-label={`Verified: see what we checked for ${name}`}><Tick /><span>Verified</span></summary>
      <div className="vpop" role="dialog" aria-label={`What we verified for ${name}`}>
        <p className="vpop-title"><Tick /> What we verified</p>
        <ul>
          {checks.map((c) => (
            <li key={c.label} className={c.ok ? "ok" : "wait"}>
              <b>{c.label}</b>
              <span>{c.ok ? c.detail : `Not checked yet: ${c.detail}`}</span>
            </li>
          ))}
        </ul>
        {checkedOn && <p className="vpop-foot">Last checked {checkedOn}. <a href="/for-hosts#checks">How we check hosts</a></p>}
        {!checkedOn && <p className="vpop-foot"><a href="/for-hosts#checks">How we check hosts</a></p>}
      </div>
    </details>
  );
}
