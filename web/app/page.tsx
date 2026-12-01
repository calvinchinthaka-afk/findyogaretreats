import { Shell } from "@/components/Shell";
import { RetreatCard } from "@/components/RetreatCard";
import { readContent } from "@/lib/content";
import { JsonLdRaw } from "@/components/JsonLd";
import { searchRetreats } from "@/lib/retreats";

export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const c = readContent("index")!;
  const live = await searchRetreats({}, 6);
  // Put real, newly listed retreats straight after the hero.
  const cut = c.html.indexOf("</section>") + "</section>".length;
  return (
    <Shell hero>
      <JsonLdRaw json={c.jsonld ?? ""} />
      <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: c.html.slice(0, cut) }} />
      {live.length > 0 && (
        <section>
          <div className="wrap">
            <div className="section-head"><div><p className="eyebrow">Just listed</p><h2>Book these retreats now</h2></div><a className="link-arrow" href="/search">See all retreats</a></div>
            <div className="cards">{live.map((r) => <RetreatCard key={r.id} r={r} />)}</div>
          </div>
        </section>
      )}
      <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: c.html.slice(cut) }} />
    </Shell>
  );
}
