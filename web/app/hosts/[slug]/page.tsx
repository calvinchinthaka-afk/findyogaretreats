import type { Metadata } from "next";
import { JsonLd, SITE, breadcrumb, webPage, itemList } from "@/components/JsonLd";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { VerifiedTick } from "@/components/VerifiedTick";
import { AsSeenIn } from "@/components/AsSeenIn";
import { RetreatCard } from "@/components/RetreatCard";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
import { getViewer, isModerator } from "@/lib/auth";
import { searchRetreats } from "@/lib/retreats";
import type { Host } from "@/lib/types";

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  if (!isConfigured.supabase()) return null;
  const { data } = await admin().from("hosts").select("*").eq("slug", slug).maybeSingle<Host>();
  return data;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const h = await load((await params).slug);
  if (!h) return {};
  const description = (h.bio ?? `Yoga retreats hosted by ${h.name}${h.location ? ` in ${h.location}` : ""}. See dates, prices, reviews and what we verified.`).slice(0, 160);
  return { title: `${h.name}: Yoga Retreats | FindYogaRetreats`, description, alternates: { canonical: `/hosts/${h.slug}` },
    openGraph: { type: "profile", title: `${h.name}: yoga retreats`, description, images: h.photo_url ? [h.photo_url] : undefined } };
}

/** Instagram-style host profile: stats, highlights, photo grid, retreats, follow. */
export default async function HostProfile({ params }: Props) {
  const h = await load((await params).slug);
  if (!h) notFound();
  const v = await getViewer();
  const visible = h.verification_status === "verified" || h.is_sample || v?.host?.id === h.id || isModerator(v);
  if (!visible || h.verification_status === "suspended") notFound();
  const db = admin();
  const [retreats, { data: checks }, { count: followers }, { data: reviews }, { data: merch }] = await Promise.all([
    searchRetreats({ hostId: h.id }),
    db.from("verifications").select("type, checked_at").eq("host_id", h.id).eq("status", "passed"),
    db.from("host_follows").select("user_id", { count: "exact", head: true }).eq("host_id", h.id),
    db.from("reviews").select("rating, booking:bookings!inner(host_id)").eq("booking.host_id", h.id).eq("published", true),
    db.from("merch_designs").select("id, template").eq("host_id", h.id).eq("status", "live"),
  ]);
  const following = v ? !!(await db.from("host_follows").select("host_id").eq("user_id", v.id).eq("host_id", h.id).maybeSingle()).data : false;
  const ratings = (reviews ?? []).map((r) => r.rating as number);
  const avg = ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : "–";
  const photos = retreats.flatMap((r) => r.images).slice(0, 12);
  return (
    <Shell>
      <JsonLd data={[breadcrumb(`/hosts/${h.slug}`, [[h.name, `/hosts/${h.slug}`]]),
        webPage(`/hosts/${h.slug}`, { type: "ProfilePage", name: `${h.name} yoga retreats`, description: h.bio?.slice(0, 160), mainEntity: `${SITE}/hosts/${h.slug}#host` }),
        { "@type": "Organization", "@id": `${SITE}/hosts/${h.slug}#host`, name: h.name, url: `${SITE}/hosts/${h.slug}`, description: h.bio ?? undefined, image: h.photo_url ?? undefined,
          address: h.location ? { "@type": "PostalAddress", addressLocality: h.location } : undefined,
          ...(ratings.length ? { aggregateRating: { "@type": "AggregateRating", ratingValue: avg, reviewCount: ratings.length, bestRating: 5 } } : {}) },
        ...(retreats.length > 1 ? [itemList(`/hosts/${h.slug}`, `Retreats by ${h.name}`, retreats.map((r) => ({ name: r.title, url: `/retreats/${r.slug}` })))] : [])]} />
      <main className="wrap app-page" style={{ maxWidth: 980 }}>
        <div className="ig-head">
          {h.photo_url ? <img className="ig-avatar" src={h.photo_url} alt="" /> : <span className="ig-avatar">{h.name.charAt(0)}</span>}
          <div className="ig-info">
            <div className="row"><h1 style={{ margin: 0 }}>{h.name}</h1><VerifiedTick checks={checks ?? []} isNew={h.trust_status === "new"} sample={h.is_sample} />{h.trust_status === "trusted" && <span className="badge green">Trusted host</span>}</div>
            <div><AsSeenIn hostId={h.id} /></div>
            <div className="ig-stats"><span><b>{retreats.length}</b> retreats</span><span><b>{ratings.length}</b> reviews</span><span><b>{avg}</b> rating</span><span><b>{followers ?? 0}</b> followers</span></div>
            {h.location && <p className="muted" style={{ margin: "4px 0" }}><Icon name="pin" /> {h.location}</p>}
            {h.bio && <p style={{ whiteSpace: "pre-line" }}>{h.bio}</p>}
            <form action="/api/follow" method="post"><input type="hidden" name="host_id" value={h.id} /><input type="hidden" name="slug" value={h.slug} />
              <button className={`btn btn-sm ${following ? "btn-outline" : "btn-dark"}`}>{following ? "Following ✓" : "Follow for new dates"}</button></form>
          </div>
        </div>
        {retreats.length > 0 && (
          <div className="ig-highlights">{retreats.map((r) => (
            <a key={r.id} href={`/retreats/${r.slug}`}><img src={r.images[0]} alt="" /><small>{r.location}</small></a>
          ))}</div>
        )}
        {photos.length > 0 && <div className="ig-grid">{photos.map((src, i) => <img key={i} src={src} alt="" loading="lazy" />)}</div>}
        <h2 className="mt-3">Retreats</h2>
        {retreats.length ? <div className="cards">{retreats.map((r) => <RetreatCard key={r.id} r={r} />)}</div> : <p className="muted">No dates open right now. Follow to hear first.</p>}
        {(merch ?? []).length > 0 && <p className="mt-2"><a className="btn btn-outline" href={`/merch/${h.slug}`}><Icon name="gift" /> {h.name} merch</a></p>}
      </main>
    </Shell>
  );
}
