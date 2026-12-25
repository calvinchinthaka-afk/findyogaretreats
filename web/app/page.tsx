import { Shell } from "@/components/Shell";
import { RetreatCard } from "@/components/RetreatCard";
import { readContent } from "@/lib/content";
import { JsonLdRaw } from "@/components/JsonLd";
import { searchRetreats } from "@/lib/retreats";
import { listTeachers } from "@/lib/teachers";
import { TeacherTiles } from "@/components/TeacherCard";
import { Emily } from "@/components/Emily";

export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const c = readContent("index")!;
  // The static preview's example cards: this site shows real retreats in "Just listed" instead.
  c.html = c.html.replace(/<!--sample-picks-->[\s\S]*?<!--\/sample-picks-->/, "");
  const [live, teachers] = await Promise.all([searchRetreats({}, 6), listTeachers({}, 16)]);
  // Put real, newly listed retreats straight after the hero.
  const cut = c.html.indexOf("</section>") + "</section>".length;
  return (
    <Shell hero>
      <JsonLdRaw json={c.jsonld ?? ""} />
      <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: c.html.slice(0, cut) }} />
      <section className="emily-section" id="emily" aria-labelledby="emilyTitle">
        <div className="wrap">
          <div className="emily-intro">
            <span className="emily-face" aria-hidden="true">E</span>
            <div>
              <p className="eyebrow">Let us help you choose</p>
              <h2 id="emilyTitle">Talk to Emily, our digital yogi</h2>
              <p className="lede">Tell Emily what you’re looking for, by typing or out loud. She’ll suggest retreats and teachers that fit, and guide you through to booking.</p>
            </div>
          </div>
          <Emily />
        </div>
      </section>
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
              <div className="section-head"><div><p className="eyebrow">Find a teacher</p><h2>Discover yoga teachers</h2></div><a className="link-arrow" href="/teachers">All yoga teachers <svg className="icon" style={{ width: 18 }}><use href="#i-arrow" /></svg></a></div>
              <TeacherTiles teachers={teachers} />
            </div>
          </section>
          <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: rest.slice(b + "<!--/teachers-->".length) }} />
        </>);
      })()}
      <script src="/assets/voice.js" defer />
    </Shell>
  );
}
