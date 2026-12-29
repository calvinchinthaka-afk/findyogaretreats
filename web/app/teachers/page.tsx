import { asset } from "@/lib/asset";
import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { TeacherCard } from "@/components/TeacherCard";
import { AskEmily } from "@/components/AskEmily";
import { JsonLd, SITE, breadcrumb, webPage } from "@/components/JsonLd";
import { single } from "@/lib/params";
import { allTeachers, listTeachers, teacherOptions, langName } from "@/lib/teachers";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Find a Yoga Teacher: Retreat Teachers by Style and Place",
  description: "Find a yoga teacher who suits you, then join their retreat. Search by place, yoga style, experience and the languages they speak, and see their certificates.",
  alternates: { canonical: "/teachers" },
};

type SP = Record<string, string | string[] | undefined>;

export default async function Teachers({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = single(await searchParams);
  const years = Number(sp.years) || 0;
  const q = (sp.q ?? "").trim();
  const [found, opts, all] = await Promise.all([
    listTeachers({ country: sp.where || undefined, style: sp.style || undefined, expertise: sp.expertise || undefined, lang: sp.lang || undefined, years }, 500),
    teacherOptions(),
    allTeachers(),
  ]);
  // Free-text search: name, place, style, expertise, language or anything in their tagline.
  const norm = (x: string) => x.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const words = norm(q).split(/\s+/).filter((w) => w.length > 1 && !["in", "and", "the", "who", "with", "teacher", "teachers", "yoga", "speaks", "speak"].includes(w));
  const hay = (t: (typeof found)[number]) => norm([t.display_name, t.location, t.country, t.tagline, ...t.styles, ...t.expertise, ...t.languages.map(langName)].filter(Boolean).join(" "));
  const teachers = (words.length ? found.filter((t) => words.every((w) => hay(t).includes(w))) : found).slice(0, 60);
  const suggestions = [...new Set([...all.map((t) => t.display_name), ...opts.countries, ...all.map((t) => t.location).filter((x): x is string => !!x), ...opts.styles, ...opts.expertise, ...opts.languages.map(([, l]) => `Speaks ${l}`)])];
  const dropdowns = Boolean(sp.where || sp.style || sp.expertise || sp.lang || years);
  const filtered = dropdowns || Boolean(q);
  const sel = (name: string, label: string, any: string, options: readonly (readonly [string, string])[]) => (
    <div className="fld"><label htmlFor={`tf-${name}`}>{label}</label>
      <select id={`tf-${name}`} name={name} defaultValue={sp[name] ?? ""}><option value="">{any}</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </div>
  );
  const pair = (xs: string[]) => xs.map((x) => [x, x] as const);
  return (
    <Shell nav="teachers">
      <JsonLd data={[breadcrumb("/teachers", [["Find a teacher", "/teachers"]]),
        webPage("/teachers", { type: "CollectionPage", name: "Find a yoga teacher", description: "Verified yoga retreat teachers by location, style and language." }),
        { "@type": "ItemList", "@id": `${SITE}/teachers#teachers`, name: "Yoga teachers", itemListElement: teachers.map((t, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/teachers/${t.slug}`, name: t.display_name })) }]} />
      <main>
        <section className="page-hero">
          <div className="wrap">
            <p className="eyebrow">Find a teacher</p>
            <h1>Find a yoga teacher</h1>
            <p className="lede">Some people choose a place. Others choose a teacher. Find someone whose style, experience and language suit you, then see the retreats they lead.</p>
          </div>
        </section>
        <section style={{ paddingTop: 8 }}>
          <div className="wrap">
            <h2 className="visually-hidden">Search teachers</h2>
            <form role="search" method="get" action="/teachers">
              <div className="teacher-search">
                <label htmlFor="tf-q" className="visually-hidden">Search teachers</label>
                <input id="tf-q" name="q" type="search" defaultValue={q} list="teacherSuggest" autoComplete="off" data-voice="submit"
                  placeholder="Search by name, place, style or language, e.g. “Yin in Bali”" />
                <datalist id="teacherSuggest">{suggestions.map((x) => <option key={x} value={x.replace(/^Speaks /, "")}>{x}</option>)}</datalist>
                <button className="btn btn-primary" type="submit">Search</button>
              </div>
              <details className="teacher-more" open={dropdowns}>
              <summary>More filters: location, style, expertise, experience, language</summary>
              <div className="teacher-filters">
              {sel("where", "Location", "Anywhere", pair(opts.countries))}
              {sel("style", "Yoga style", "Any style", pair(opts.styles))}
              {sel("expertise", "Expertise", "Any expertise", pair(opts.expertise))}
              {sel("years", "Experience", "Any", [["5", "5+ years"], ["10", "10+ years"], ["15", "15+ years"]])}
              {sel("lang", "Language", "Any language", opts.languages)}
              <div className="row" style={{ gap: 8 }}><button className="btn btn-dark" type="submit">Apply</button>{filtered && <a className="btn btn-outline" href="/teachers">Clear</a>}</div>
              </div>
              </details>
            </form>
            <p className="teacher-count" aria-live="polite">{teachers.length === 1 ? "1 teacher" : `${teachers.length} teachers`}{sp.lang ? ` who speak ${langName(sp.lang)}` : ""}{q ? ` for “${q}”` : ""}</p>
            {teachers.length ? <div className="teacher-grid">{teachers.map((t) => <TeacherCard key={t.id} t={t} />)}</div>
              : <p className="muted">No teachers match yet. Try fewer filters.</p>}
          </div>
        </section>
        <AskEmily band title="Not sure who to choose? Ask Emily" lede="Tell Emily how you like to practise and she’ll suggest teachers, and the retreats they lead."
          suggestions={["A gentle Yin teacher for a beginner", "Someone who teaches Ashtanga in India", "A teacher who speaks Spanish", "Who runs women-only retreats?"]}
          placeholder="Ask Emily: the kind of teacher you’d love to practise with…" />
        <section className="band">
          <div className="wrap grid-2" style={{ gap: 48, alignItems: "center" }}>
            <div>
              <h2>Are you a yoga teacher?</h2>
              <p className="muted">Every host gets a free profile page, checked credentials and tools to run their retreats. Three free courses are coming soon.</p>
              <div className="row mt-2"><a className="btn btn-primary" href="/for-hosts#benefits">See what you get</a><a className="btn btn-outline" href="/for-hosts#sign-in">Host sign in</a></div>
            </div>
            <div className="panel">
              <h3>How we check teachers</h3>
              <ul className="cred-list">
                <li><Icon name="check" /><span>Teaching certificates checked against the register of the body that issued them</span></li>
                <li><Icon name="check" /><span>Public liability insurance, renewed every year</span></li>
                <li><Icon name="check" /><span>Identity checked by Stripe before any payout</span></li>
              </ul>
            </div>
          </div>
        </section>
      </main>
      <script src={asset("voice.js")} defer />
    </Shell>
  );
}
