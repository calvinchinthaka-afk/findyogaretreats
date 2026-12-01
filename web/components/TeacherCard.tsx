import { VerifiedBadge } from "./VerifiedBadge";
import { langName, type TeacherCardData } from "@/lib/teachers";

export function TeacherCard({ t }: { t: TeacherCardData }) {
  const place = [t.location, t.country].filter(Boolean).join(", ");
  const href = `/teachers/${t.slug}`;
  return (
    <article className="teacher-card">
      <a className="tc-photo" href={href} tabIndex={-1} aria-hidden="true">
        {t.photo_url && <img src={t.photo_url} alt="" loading="lazy" />}
      </a>
      <div className="tc-body">
        <div className="tc-name">
          <h3><a href={href}>{t.display_name}</a></h3>
          <VerifiedBadge name={t.display_name} checks={t.checks} checkedOn={t.checkedOn} />
        </div>
        <div className="tc-meta">
          {place && <span>{place}</span>}
          {t.years_teaching ? <span>{t.years_teaching} years teaching</span> : null}
          <span>{t.languages.map(langName).join(", ")}</span>
        </div>
        {t.tagline && <p className="muted" style={{ margin: "2px 0 0", fontSize: 15 }}>{t.tagline}</p>}
        <div className="tc-tags">{[...t.styles, ...t.expertise.slice(0, 1)].map((s) => <span key={s}>{s}</span>)}</div>
      </div>
    </article>
  );
}
