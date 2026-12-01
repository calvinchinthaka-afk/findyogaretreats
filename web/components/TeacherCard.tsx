import { VerifiedBadge, BadgeIcon, NameWithBadge } from "./VerifiedBadge";
import { TeacherRow } from "./TeacherRow";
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
        <h3><NameWithBadge href={href} name={t.display_name} badge={<VerifiedBadge name={t.display_name} checks={t.checks} checkedOn={t.checkedOn} />} /></h3>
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

/** Small portrait tile for the home page row, the same size as the retreat-type tiles. */
export function TeacherTile({ t }: { t: TeacherCardData }) {
  const verified = t.checks.some((c) => c.ok);
  return (
    <a className="type-tile teacher-tile" href={`/teachers/${t.slug}`}>
      {t.photo_url && <img loading="lazy" src={t.photo_url} alt="" />}
      <div>
        <strong><NameWithBadge name={t.display_name} badge={verified ? <BadgeIcon title="Verified teacher" /> : null} /></strong>
        <small>{[t.location, t.country].filter(Boolean)[0] ?? t.country}{t.styles[0] ? ` · ${t.styles[0]}` : ""}</small>
      </div>
    </a>
  );
}

export function TeacherTiles({ teachers }: { teachers: TeacherCardData[] }) {
  return <TeacherRow>{teachers.map((t) => <TeacherTile key={t.id} t={t} />)}</TeacherRow>;
}
