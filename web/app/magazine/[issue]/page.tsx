import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { JsonLd, SITE, breadcrumb, webPage } from "@/components/JsonLd";
import { IssueView } from "@/components/IssueView";
import { describe, withBrand } from "@/lib/seo.ts";
import { getViewer, staffCan } from "@/lib/auth";
import { loadIssue, publishedIssues } from "@/lib/magazine";

type Props = { params: Promise<{ issue: string }>; searchParams: Promise<Record<string, string | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await loadIssue((await params).issue);
  return l ? { title: withBrand(`Slow Miles Issue ${l.issue.number}: ${l.issue.title}`), description: describe([`Read Issue ${l.issue.number} of Slow Miles, the FindYogaRetreats magazine`, l.issue.description, "Read it online or download the PDF free"]), alternates: { canonical: `/magazine/${l.issue.slug}` } } : {};
}

export default async function IssuePage({ params, searchParams }: Props) {
  const { issue: slug } = await params;
  const sp = await searchParams;
  const moderator = staffCan(await getViewer(), "magazine");
  const loaded = await loadIssue(slug, moderator);   // moderators can preview drafts
  if (!loaded) notFound();
  const { issue, pages } = loaded;
  const all = await publishedIssues();
  return (
    <Shell nav="magazine">
      {issue.status !== "published" && <div className="wrap" style={{ paddingTop: 16 }}><p className="notice warn"><b>Draft preview.</b> Only moderators can see this issue.</p></div>}
      <JsonLd data={[breadcrumb(`/magazine/${issue.slug}`, [["Magazine", "/magazine"], [`Issue ${issue.number}`, `/magazine/${issue.slug}`]]),
        webPage(`/magazine/${issue.slug}`, { name: `Issue ${issue.number}, ${issue.title}`, description: issue.description ?? undefined, image: issue.cover_url ?? undefined, mainEntity: `${SITE}/magazine/${issue.slug}#issue` }),
        { "@type": "PublicationIssue", "@id": `${SITE}/magazine/${issue.slug}#issue`, issueNumber: String(issue.number), name: `Issue ${issue.number}, ${issue.title}`, datePublished: issue.published_at?.slice(0, 10),
          isPartOf: { "@type": "Periodical", name: "Slow Miles", alternateName: "The FindYogaRetreats Magazine", publisher: { "@id": `${SITE}/#organization` } } }]} />
      <IssueView issue={issue} pages={pages} all={all} sp={sp} single />
    </Shell>
  );
}
