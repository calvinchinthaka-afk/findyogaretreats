import { photo, THUMB } from "@/lib/photo.ts";
import type { Metadata } from "next";
import { JsonLd, SITE, breadcrumb, webPage, itemList } from "@/components/JsonLd";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ReportLink } from "@/components/ReportLink";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { VerifiedTick } from "@/components/VerifiedTick";
import { AsSeenIn } from "@/components/AsSeenIn";
import { RetreatCard } from "@/components/RetreatCard";
import { admin } from "@/lib/supabase/server";
import { env, isConfigured } from "@/lib/env";
import { describe, shared, withBrand } from "@/lib/seo.ts";
import { getViewer, staffCan } from "@/lib/auth";
import { searchRetreats } from "@/lib/retreats";
import { allTeachers } from "@/lib/teachers";
import { isExampleStory } from "@/lib/article.ts";
import { shownSocial } from "@/lib/social.ts";
import { TeacherCard } from "@/components/TeacherCard";
import { ArticleCard } from "@/components/ArticleCard";
import { ShareButton } from "@/components/ShareButton";
import { SocialLinks } from "@/components/SocialLinks";
import type { Host } from "@/lib/types";

type Props = { params: Promise<{ slug: string }> };

const load = cache(async (slug: string) => {
  if (!isConfigured.supabase()) return null;
  const { data } = await admin().from("hosts").select("*").eq("slug", slug).maybeSingle<Host>();
  return data;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const h = await load((await params).slug);
  if (!h || h.verification_status === "suspended" || !(h.verification_status === "verified" || h.is_sample)) return {};
  const description = describe([`${h.name} hosts yoga retreats${h.location ? ` in ${h.location}` : ""}`, h.bio && h.bio.length < 110 ? h.bio : null, "See their retreats, dates, prices and refund terms, and follow them for new dates"]);
  return { title: withBrand(`${h.name}: Yoga Retreats`), description, alternates: { canonical: `/hosts/${h.slug}` },
    openGraph: shared({ type: "profile", title: `${h.name}: yoga retreats`, description, images: [h.photo_url] }),
    ...(h.is_sample ? { robots: { index: false } } : {}) };
}

/** Instagram-style host profile: stats, highlights, photo grid, retreats, follow. */
export default async function HostProfile({ params, searchParams }: Props & { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const [h, v] = await Promise.all([load(slug), getViewer()]);
  if (!h) notFound();
  const visible = h.verification_status === "verified" || h.is_sample || v?.host?.id === h.id || staffCan(v, "retreats", "hosts");
  if (!visible || h.verification_status === "suspended") notFound();
  const db = admin();
  const [retreats, { data: checks }, { count: followers }, { data: reviews }, { data: merch }, teachers, { data: stories }] = await Promise.all([
    searchRetreats({ hostId: h.id }),
    db.from("verifications").select("type, checked_at").eq("host_id", h.id).eq("status", "passed").neq("type", "other_insurance"),
    db.from("host_follows").select("user_id", { count: "exact", head: true }).eq("host_id", h.id),
    db.from("reviews").select("rating, booking:bookings!inner(host_id)").eq("booking.host_id", h.id).eq("published", true),
    db.from("merch_designs").select("id, template").eq("host_id", h.id).eq("status", "live"),
    allTeachers().then((all) => all.filter((t) => t.host_id === h.id)),
    db.from("articles").select("id, slug, title, excerpt, cover_url, kind, body").eq("host_id", h.id).eq("status", "published").order("published_at", { ascending: false }).limit(6),
  ]);
  const reads = ((stories ?? []) as { id: string; slug: string; title: string; excerpt: string | null; cover_url: string | null; kind: string; body: string }[]).filter((a) => h.is_sample || !isExampleStory(a)).slice(0, 3);
  const social = shownSocial(h.social);
  const following = v ? !!(await db.from("host_follows").select("host_id").eq("user_id", v.id).eq("host_id", h.id).maybeSingle()).data : false;
  const ratings = (reviews ?? []).map((r) => r.rating as number);
  const avg = ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : "–";
  // While the site is a preview, reviews and checks are examples, so they are not shown as facts.
  const isExample = env.previewMode || h.is_sample;
  const photos = retreats.flatMap((r) => r.images.map((src, i) => ({ src, alt: `${r.title}: photo ${i + 1}` }))).slice(0, 12);
  return (
    <Shell>
      <JsonLd data={[breadcrumb(`/hosts/${h.slug}`, [[h.name, `/hosts/${h.slug}`]]),
        webPage(`/hosts/${h.slug}`, { type: "ProfilePage", name: `${h.name} yoga retreats`, description: h.bio?.slice(0, 160), mainEntity: `${SITE}/hosts/${h.slug}#host` }),
        { "@type": "Organization", "@id": `${SITE}/hosts/${h.slug}#host`, name: h.name, url: `${SITE}/hosts/${h.slug}`, description: h.bio ?? undefined, image: h.photo_url ?? undefined,
          ...(social.length && !h.is_sample ? { sameAs: social.map((s) => s.url) } : {}),
          address: h.location ? { "@type": "PostalAddress", addressLocality: h.location } : undefined, },
        ...(retreats.length > 1 ? [itemList(`/hosts/${h.slug}`, `Retreats by ${h.name}`, retreats.map((r) => ({ name: r.title, url: `/retreats/${r.slug}` })))] : [])]} />
      <main className="wrap app-page" style={{ maxWidth: 980 }}>
        <div className="ig-head">
          {h.photo_url ? <img className="ig-avatar" {...photo(h.photo_url, THUMB)} alt={h.name} /> : <span className="ig-avatar">{h.name.charAt(0)}</span>}
          <div className="ig-info">
            <div className="row"><h1 style={{ margin: 0 }}>{h.name}</h1><VerifiedTick checks={checks ?? []} isNew={h.trust_status === "new"} sample={isExample} />{h.trust_status === "trusted" && <span className="badge green">Trusted host</span>}</div>
            <div><AsSeenIn hostId={h.id} /></div>
            <div className="ig-stats"><span><b>{retreats.length}</b> {retreats.length === 1 ? "retreat" : "retreats"}</span>{!isExample && ratings.length > 0 && <><span><b>{ratings.length}</b> {ratings.length === 1 ? "review" : "reviews"}</span><span><b>{avg}</b> rating</span></>}{(followers ?? 0) > 0 && <span><b>{followers}</b> {followers === 1 ? "follower" : "followers"}</span>}</div>
            {h.location && <p className="muted" style={{ margin: "4px 0" }}><Icon name="pin" /> {h.location}</p>}
            {h.bio && <p style={{ whiteSpace: "pre-line" }}>{h.bio}</p>}
            <SocialLinks social={h.social} name={h.name} />
            {sp.follow === "1" && v && !following && <p className="notice" role="status">You’re signed in. Press “Follow for new dates” once more to follow {h.name}.</p>}
            <div className="row"><form action="/api/follow" method="post"><input type="hidden" name="host_id" value={h.id} /><input type="hidden" name="slug" value={h.slug} /><input type="hidden" name="want" value={following ? "0" : "1"} />
              <button className={`btn btn-sm ${following ? "btn-outline" : "btn-dark"}`} aria-label={following ? `Stop following ${h.name}` : undefined}>{following ? "Following ✓" : "Follow for new dates"}</button></form>
              <ShareButton url={`/hosts/${h.slug}`} title={`${h.name}: yoga retreats`} image={h.photo_url} icon /></div>
          </div>
        </div>
        {retreats.length > 0 && (
          <div className="ig-highlights">{retreats.map((r) => (
            <a key={r.id} href={`/retreats/${r.slug}`}><img {...photo(r.images[0], THUMB)} alt={r.title} loading="lazy" /><small>{r.location}</small></a>
          ))}</div>
        )}
        {photos.length > 0 && <div className="ig-grid">{photos.map((p, i) => <img key={i} {...photo(p.src, "(max-width: 700px) 33vw, 320px", "1:1")} alt={p.alt} loading="lazy" />)}</div>}
        <h2 className="mt-3">Retreats</h2>
        {retreats.length ? <div className="cards">{retreats.map((r) => <RetreatCard key={r.id} r={r} />)}</div> : <p className="muted">No dates open right now. Follow to hear first.</p>}
        {teachers.length > 0 && <><h2 className="mt-3">{teachers.length === 1 ? "Teacher" : "Teachers"}</h2><div className="teacher-grid">{teachers.map((t) => <TeacherCard key={t.id} t={t} />)}</div></>}
        {reads.length > 0 && <><h2 className="mt-3">In our Journal</h2><div className="cards">{reads.map((a) => <ArticleCard key={a.id} a={a} />)}</div></>}
        {(merch ?? []).length > 0 && <p className="mt-2"><a className="btn btn-outline" href={`/merch/${h.slug}`}><Icon name="gift" /> {h.name} merch</a></p>}
        <ReportLink page={`/hosts/${h.slug}`} what="host" />
      </main>
    </Shell>
  );
}
