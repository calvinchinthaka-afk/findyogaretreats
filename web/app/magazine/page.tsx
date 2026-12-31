import { shared } from "@/lib/seo.ts";
import { asset } from "@/lib/asset";
import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { JsonLd, JsonLdRaw, SITE, breadcrumb, webPage } from "@/components/JsonLd";
import { IssueView } from "@/components/IssueView";
import { AskEmily } from "@/components/AskEmily";
import { readContent } from "@/lib/content";
import { loadIssue, publishedIssues } from "@/lib/magazine";

// The quarterly Magazine. Shows the latest published issue from the database; until the
// first issue is published, the sample issue from ../src/magazine.html.
const sample = readContent("magazine")!;

export async function generateMetadata(): Promise<Metadata> {
  const latest = (await publishedIssues())[0];
  return latest
    ? { title: "Slow Miles: The Yoga Retreat Magazine | FindYogaRetreats", description: "Slow Miles is the FindYogaRetreats magazine: long reads about yoga, places and teachers. Read the latest issue online, or download it free as a PDF.", alternates: { canonical: "/magazine" }, openGraph: shared({ images: [latest.cover_url] }) }
    : { title: sample.title, description: sample.description, alternates: { canonical: "/magazine" } };
}

export default async function Magazine({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const all = await publishedIssues();
  const loaded = all[0] ? await loadIssue(all[0].slug) : null;
  if (!loaded) {
    return (
      <Shell nav="magazine">
        <JsonLdRaw json={sample.jsonld ?? ""} />
        <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: sample.html }} />
        <AskEmily title="Ask Emily about anything you read" lede="Read about a place or a teacher you liked? Ask Emily to find retreats like it."
          suggestions={["Retreats like the Algarve feature", "Is a first retreat right for me?", "What should I pack?", "Retreats with Sari Dewi"]}
          placeholder="Ask Emily about a story, a place or a teacher…" />
        <script src={asset("magazine.js")} defer />
      </Shell>
    );
  }
  const { issue, pages } = loaded;
  return (
    <Shell nav="magazine">
      <JsonLd data={[breadcrumb("/magazine", [["Magazine", "/magazine"]]),
        webPage("/magazine", { type: "CollectionPage", name: "Slow Miles, the FindYogaRetreats magazine", description: issue.description ?? undefined, image: issue.cover_url ?? undefined, mainEntity: `${SITE}/magazine/${issue.slug}#issue` }),
        { "@type": "PublicationIssue", "@id": `${SITE}/magazine/${issue.slug}#issue`, issueNumber: String(issue.number), name: `Issue ${issue.number}, ${issue.title}`, datePublished: issue.published_at?.slice(0, 10),
          image: issue.cover_url ?? undefined, url: `${SITE}/magazine/${issue.slug}`, isPartOf: { "@type": "Periodical", name: "Slow Miles", alternateName: "The FindYogaRetreats Magazine", publisher: { "@id": `${SITE}/#organization` } } }]} />
      <IssueView issue={issue} pages={pages} all={all} sp={sp} />
    </Shell>
  );
}
