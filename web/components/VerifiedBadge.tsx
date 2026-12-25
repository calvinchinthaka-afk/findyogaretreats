"use client";
import { useEffect, useRef, useState } from "react";

// While the site is a preview, the people shown are examples, and the badge says so.
const EXAMPLE = process.env.NEXT_PUBLIC_PREVIEW_MODE !== "false";

export type Check = { label: string; detail: string; ok: boolean };

/** The blue verified badge (scalloped, like Instagram's), sized to the text it follows. */
export function BadgeIcon({ title = "Verified" }: { title?: string }) {
  return (
    <svg className="vbadge-icon" viewBox="0 0 24 24" role="img" aria-label={title}>
      <path d="M10.65 0.98Q12.00 0.00 13.35 0.98Q14.69 1.95 16.35 1.78Q18.00 1.61 18.68 3.13Q19.35 4.65 20.87 5.32Q22.39 6.00 22.22 7.65Q22.05 9.31 23.02 10.65Q24.00 12.00 23.02 13.35Q22.05 14.69 22.22 16.35Q22.39 18.00 20.87 18.68Q19.35 19.35 18.68 20.87Q18.00 22.39 16.35 22.22Q14.69 22.05 13.35 23.02Q12.00 24.00 10.65 23.02Q9.31 22.05 7.65 22.22Q6.00 22.39 5.32 20.87Q4.65 19.35 3.13 18.68Q1.61 18.00 1.78 16.35Q1.95 14.69 0.98 13.35Q0.00 12.00 0.98 10.65Q1.95 9.31 1.78 7.65Q1.61 6.00 3.13 5.32Q4.65 4.65 5.32 3.13Q6.00 1.61 7.65 1.78Q9.31 1.95 10.65 0.98Z" fill="#0095F6" />
      <path d="M7.4 12.3l3 3 6.2-6.6" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Verified badge after a name. Tap it to see exactly what we checked, and who with. */
export function VerifiedBadge({ name, checks, checkedOn }: { name: string; checks: Check[]; checkedOn?: string | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("click", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", close); };
  }, [open]);
  if (!checks.some((c) => c.ok)) return null;
  return (
    <span className="vbadge" ref={ref}>
      <button type="button" className="vbadge-btn" aria-expanded={open} aria-label={`Verified: see what we checked for ${name}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(!open); }}>
        <BadgeIcon />
      </button>
      {open && (
        <span className="vpop" role="dialog" aria-label={`What we verified for ${name}`}>
          <span className="vpop-title"><BadgeIcon /> {EXAMPLE ? "Example of a verified profile" : "Verified by FindYogaRetreats"}</span>
          {EXAMPLE && <span className="vpop-item"><span>This person isn’t real. Here’s what guests will see once a teacher passes our checks.</span></span>}
          <span className="vpop-list">
            {checks.map((c) => (
              <span key={c.label} className={`vpop-item ${c.ok ? "ok" : "wait"}`}>
                <b>{c.label}</b>
                <span>{c.ok ? c.detail : `Not checked yet: ${c.detail}`}</span>
              </span>
            ))}
          </span>
          <span className="vpop-foot">{checkedOn ? `Last checked ${checkedOn}. ` : ""}<a href="/for-hosts#checks">How we check hosts</a></span>
        </span>
      )}
    </span>
  );
}

/** A name with its badge glued to the last word, so the badge never wraps onto a line by itself. */
export function NameWithBadge({ name, badge, href }: { name: string; badge: React.ReactNode; href?: string }) {
  const i = name.lastIndexOf(" ");
  const first = i > 0 ? `${name.slice(0, i)} ` : "", last = name.slice(i + 1);
  const link = (t: string) => (href ? <a href={href}>{t}</a> : t);
  return <>{first && link(first)}<span className="nowrap">{link(last)}{badge}</span></>;
}
