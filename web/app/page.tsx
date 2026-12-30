import { asset } from "@/lib/asset";
import { Shell } from "@/components/Shell";
import { RetreatCard } from "@/components/RetreatCard";
import { readContent } from "@/lib/content";
import { JsonLdRaw } from "@/components/JsonLd";
import { searchRetreats } from "@/lib/retreats";
import { listTeachers } from "@/lib/teachers";
import { TeacherTiles } from "@/components/TeacherCard";
import { Emily } from "@/components/Emily";
import { linkCountries } from "@/lib/destinations.ts";

export const dynamic = "force-dynamic";
const home = readContent("index")!;
export const metadata = { title: home.title, description: home.description, alternates: { canonical: "/" } };

const Html = ({ html }: { html: string }) => <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />;

export default async function Home() {
  const c = readContent("index")!;
  // The static preview's example cards: this site shows real retreats in "Just listed" instead.
  c.html = c.html.replace(/<!--sample-picks-->[\s\S]*?<!--\/sample-picks-->/, "");
  c.html = linkCountries(c.html);
  const [live, teachers] = await Promise.all([searchRetreats({}, 6), listTeachers({}, 16)]);
  // Order: hero, Emily, destinations and quiz, teachers, promise, real retreats, then the rest.
  const cut = c.html.indexOf("</section>") + "</section>".length;
  const [places = "", sampleTeachers = "", promise = "", rest = ""] = c.html.slice(cut).split(/<!--\/?teachers-->|<!--live-retreats-->/);
  return (
    <Shell hero>
      <JsonLdRaw json={c.jsonld ?? ""} />
      <Html html={c.html.slice(0, cut)} />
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
      <Html html={places} />
      {teachers.length < 3 ? <Html html={sampleTeachers} /> : (
        <section className="discover-teachers" id="teachers">
          <div className="wrap">
            <div className="section-head"><div><p className="eyebrow">Find a teacher</p><h2>Discover yoga teachers</h2></div><a className="link-arrow" href="/teachers">All yoga teachers <svg className="icon" style={{ width: 18 }}><use href="#i-arrow" /></svg></a></div>
            <TeacherTiles teachers={teachers} />
          </div>
        </section>
      )}
      <Html html={promise} />
      {live.length > 0 && (
        <section id="retreats">
          <div className="wrap">
            <div className="section-head"><div><p className="eyebrow">Just listed</p><h2>Book these retreats now</h2></div><a className="link-arrow" href="/search">See all retreats</a></div>
            <div className="cards">{live.map((r) => <RetreatCard key={r.id} r={r} />)}</div>
          </div>
        </section>
      )}
      <Html html={rest} />
      <script src={asset("voice.js")} defer />
    </Shell>
  );
}
