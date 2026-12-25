import { photo } from "@/lib/photo.ts";
import type { Metadata } from "next";
import { JsonLd, SITE, breadcrumb, webPage, itemList } from "@/components/JsonLd";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { RetreatCard } from "@/components/RetreatCard";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
import { searchRetreats } from "@/lib/retreats";
import { env } from "@/lib/env";
import { describe, withBrand } from "@/lib/seo.ts";
import { langName, onlyPublic, withChecks } from "@/lib/teachers";
import { getViewer, isModerator } from "@/lib/auth";
import { VerifiedBadge, NameWithBadge } from "@/components/VerifiedBadge";

type Props = { params: Promise<{ slug: string }> };
type Teacher = { id: string; slug: string; display_name: string; photo_url: string | null; styles: string[]; certifications: { name: string; body?: string; verified?: boolean }[]; years_teaching: number | null; languages: string[]; story: Record<string, string>; host_id: string | null;
  location: string | null; country: string | null; expertise: string[] | null; tagline: string | null; user_id: string | null; is_sample: boolean };

const QUESTIONS: [string, string][] = [
  ["started", "How I started"], ["why", "Why I teach"], ["inspires", "What inspires me"], ["style", "My style and what’s different"],
  ["suits", "Who my retreats suit"], ["take_home", "What guests take home"], ["fun_fact", "A fun fact"],
];

async function load(slug: string) {
  if (!isConfigured.supabase()) return null;
  const { data } = await admin().from("teachers").select("*").eq("slug", slug).maybeSingle<Teacher>();
  return data;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await load((await params).slug);
  if (!t) return {};
  const place = [t.location, t.country].filter(Boolean).join(", ");
  const description = describe([`${t.display_name} teaches ${t.styles.join(", ") || "yoga"}${place ? ` in ${place}` : ""}`, t.tagline, "See their story, languages, certificates and upcoming retreats"]);
  return { title: withBrand(`${t.display_name}, Yoga Teacher`), description, alternates: { canonical: `/teachers/${t.slug}` },
    openGraph: { type: "profile", title: `${t.display_name}, yoga teacher`, description, images: t.photo_url ? [t.photo_url] : undefined } };
}

/** Teacher portfolio laid out like a knowledge panel. Usable as a "link in bio". */
export default async function TeacherPage({ params }: Props) {
  const t = await load((await params).slug);
  if (!t) notFound();
  const isLive = (await onlyPublic([t])).length > 0;
  if (!isLive) { const viewer = await getViewer(); if (!viewer || (viewer.id !== t.user_id && !isModerator(viewer))) notFound(); }
  const db = admin();
  const { data: links } = await db.from("retreat_teachers").select("retreat_id").eq("teacher_id", t.id);
  const ids = (links ?? []).map((l) => l.retreat_id as string);
  const retreats = ids.length ? await searchRetreats({ ids }) : [];
  const [v] = await withChecks([{ host_id: t.host_id, certifications: t.certifications }]);
  const jsonLd = {
    "@type": "Person", "@id": `${SITE}/teachers/${t.slug}#person`, name: t.display_name, image: t.photo_url ?? undefined, jobTitle: "Yoga teacher",
    url: `${env.siteUrl}/teachers/${t.slug}`, knowsLanguage: t.languages, homeLocation: t.location || t.country ? { "@type": "Place", name: [t.location, t.country].filter(Boolean).join(", ") } : undefined, knowsAbout: [...t.styles, ...(t.expertise ?? [])], hasCredential: t.certifications.map((c) => ({ "@type": "EducationalOccupationalCredential", name: c.name })),
    performerIn: retreats.flatMap((r) => r.dates.slice(0, 3).map((d) => ({ "@type": "Event", name: r.title, startDate: d.start_date, endDate: d.end_date, location: { "@type": "Place", name: [r.location, r.country].filter(Boolean).join(", ") } }))),
  };
  return (
    <Shell>
      <JsonLd data={[breadcrumb(`/teachers/${t.slug}`, [["Find a teacher", "/teachers"], [t.display_name, `/teachers/${t.slug}`]]),
        webPage(`/teachers/${t.slug}`, { type: "ProfilePage", name: `${t.display_name}, yoga teacher`, description: t.story.why, mainEntity: `${SITE}/teachers/${t.slug}#person` }), jsonLd]} />
      <main className="wrap app-page" style={{ maxWidth: 1040 }}>
        {!isLive && <p className="notice warn"><b>Preview.</b> Only you and our team can see this page. It goes public once <a href="/host/verification">your checks</a> are complete.</p>}
        <div className="kp">
          <div className="kp-main">
            <p className="eyebrow">Yoga teacher</p>
            <h1><NameWithBadge name={t.display_name} badge={<VerifiedBadge name={t.display_name} checks={v.checks} checkedOn={v.checkedOn} />} /></h1>
            {(t.location || t.country) && <p className="muted" style={{ margin: "4px 0 0" }}>{[t.location, t.country].filter(Boolean).join(", ")}</p>}
            {t.tagline && <p className="lede" style={{ marginTop: 10 }}>{t.tagline}</p>}
            <h2>About {t.display_name.split(" ")[0]}</h2>
            {QUESTIONS.filter(([k]) => t.story[k]).map(([k, q]) => <section key={k}><h3>{q}</h3><p>{t.story[k]}</p></section>)}
            <h2 className="mt-3">Retreats with {t.display_name.split(" ")[0]}</h2>
            {retreats.length ? <div className="cards cols-2">{retreats.map((r) => <RetreatCard key={r.id} r={r} />)}</div> : <p className="muted">No upcoming retreats.</p>}
          </div>
          <aside className="kp-box panel">
            {t.photo_url && <img {...photo(t.photo_url, "(max-width: 700px) 92vw, 340px")} alt={`${t.display_name}, yoga teacher${t.location ? ` in ${t.location}` : ""}`} />}
            <dl className="kv">
              <dt>Styles</dt><dd>{t.styles.join(", ") || "—"}</dd>
              {t.expertise?.length ? <><dt>Expertise</dt><dd>{t.expertise.join(", ")}</dd></> : null}
              {t.years_teaching ? <><dt>Teaching</dt><dd>{t.years_teaching} years</dd></> : null}
              <dt>Languages</dt><dd>{t.languages.map(langName).join(", ")}</dd>
              <dt>Certificates</dt><dd>{t.certifications.map((c) => <div key={c.name}>{c.name}{c.verified ? " ✓" : ""}</div>)}</dd>
            </dl>
            <p className="small muted">✓ = checked by FindYogaRetreats against the register.</p>
          </aside>
        </div>
      </main>
    </Shell>
  );
}
