import { asset } from "@/lib/asset";
import { AskEmily } from "./AskEmily";
import { ShareButton } from "./ShareButton";
import { MagazineIssue, MagazineBar } from "./MagazineIssue";
import { downloadIssue } from "@/app/actions/magazine";
import type { Issue, MagPage } from "@/lib/magazine";

/** Issue reader, PDF download (email sign-up) and back issues. Shared by /magazine and /magazine/[issue]. */
export function IssueView({ issue, pages, all, sp, single }: { issue: Issue; pages: MagPage[]; all: Issue[]; sp: Record<string, string | undefined>; single?: boolean }) {
  return (
    <main>
      <section className="page-hero mag-hero">
        <div className="wrap">
          <p className="eyebrow">{single ? "Slow Miles magazine" : `Latest: Issue ${issue.number}, ${issue.title}`}</p>
          <h1>{single ? `Issue ${issue.number}: ${issue.title}` : "Slow Miles, the yoga retreat magazine"}</h1>
          {issue.description && <p className="lede">{issue.description}</p>}
          <div className="row mt-2"><a className="btn btn-primary" href="#read">Read Issue {issue.number}</a><a className="btn btn-outline" href="#download">Download the PDF</a><a className="btn btn-ghost" href="/magazine/advertise">Advertise with us</a><ShareButton url={`/magazine/${issue.slug}`} title={`Slow Miles, Issue ${issue.number}: ${issue.title}`} image={issue.cover_url} className="btn btn-ghost" icon /></div>
        </div>
      </section>
      <section className="mag-reader-wrap" id="read" aria-labelledby="readTitle">
        <h2 id="readTitle" className="visually-hidden">Read Issue {issue.number}</h2>
        <MagazineIssue issue={issue} pages={pages} />
        <MagazineBar />
      </section>
      <section className="band" id="download">
        <div className="wrap grid-2" style={{ gap: 48, alignItems: "start" }}>
          <form action={downloadIssue} className="panel stack">
            <h2>Download Issue {issue.number} as a PDF</h2>
            <p className="muted" style={{ margin: 0 }}>Free. Leave your email and we’ll send you each new issue.</p>
            {sp.download === "email" && <p className="notice error">Please enter a valid email.</p>}
            {sp.download === "consent" && <p className="notice error">Please tick the box so we can send you future issues.</p>}
            <input type="hidden" name="slug" value={issue.slug} />
            <div className="fld"><label htmlFor="dlEmail">Email</label><input id="dlEmail" name="email" type="email" autoComplete="email" required /></div>
            <label className="check"><input type="checkbox" name="consent" required /> Send me the magazine and occasional news from FindYogaRetreats. I can unsubscribe at any time.</label>
            <button className="btn btn-primary" type="submit">Download the PDF</button>
          </form>
          <div>
            <h2>Back issues</h2>
            {all.length > 1 ? <ul className="timeline">{all.map((i) => <li key={i.id}><a href={`/magazine/${i.slug}`}>Issue {i.number}: {i.title}</a>{i.slug === issue.slug ? <span className="badge green">Reading</span> : null}</li>)}</ul>
              : <p className="muted">This is our first issue.</p>}
            <h2 className="mt-3" style={{ fontSize: 24 }}>Magazine or Journal?</h2>
            <p className="muted">The Magazine is for long reads. The <a href="/journal" style={{ textDecoration: "underline" }}>Journal</a> has short, practical guides.</p>
          </div>
        </div>
      </section>
      <AskEmily title="Ask Emily about anything you read" lede="Read about a place or a teacher you liked? Ask Emily to find retreats like it."
          suggestions={["Retreats like the Algarve feature", "Is a first retreat right for me?", "What should I pack?", "Retreats with Sari Dewi"]}
          placeholder="Ask Emily about a story, a place or a teacher…" />
      <script src={asset("magazine.js")} defer />
    </main>
  );
}
