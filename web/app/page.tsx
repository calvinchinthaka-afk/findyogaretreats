import { Shell } from "@/components/Shell";
import { RetreatCard } from "@/components/RetreatCard";
import { readContent } from "@/lib/content";
import { JsonLdRaw } from "@/components/JsonLd";
import { searchRetreats } from "@/lib/retreats";
import { featuredTeachers } from "@/lib/teachers";
import { TeacherCard } from "@/components/TeacherCard";

export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const c = readContent("index")!;
  const [live, teachers] = await Promise.all([searchRetreats({}, 6), featuredTeachers(6)]);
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
      {(() => {
        // The "Discover yoga teachers" block in the content is sample cards: show real teachers when we have them.
        const rest = c.html.slice(cut);
        const a = rest.indexOf("<!--teachers-->"), b = rest.indexOf("<!--/teachers-->");
        if (a < 0 || b < 0 || teachers.length < 3) return <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: rest }} />;
        return (<>
          <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: rest.slice(0, a) }} />
          <section className="discover-teachers" id="teachers">
            <div className="wrap">
              <div className="section-head"><div><p className="eyebrow">Find a teacher</p><h2>Discover yoga teachers</h2><p className="lede">Choose the person, then the place. Every teacher is checked by us.</p></div><a className="link-arrow" href="/teachers">See all teachers</a></div>
              <div className="teacher-grid">{teachers.map((t) => <TeacherCard key={t.id} t={t} />)}</div>
            </div>
          </section>
          <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: rest.slice(b + "<!--/teachers-->".length) }} />
        </>);
      })()}
      <script src="/assets/voice.js" defer />
    </Shell>
  );
}
