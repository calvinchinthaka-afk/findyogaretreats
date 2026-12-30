import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { CONTENT_PAGES, readContent } from "@/lib/content";
import { JsonLdRaw } from "@/components/JsonLd";
import { liveCards } from "@/lib/content-cards";
import { liveDestinations } from "@/lib/destination-tiles";
import { linkCountries } from "@/lib/destinations.ts";

type Props = { params: Promise<{ page: string }> };


export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { page } = await params;
  const c = (CONTENT_PAGES as readonly string[]).includes(page) ? readContent(page) : null;
  if (!c) return {};
  return { title: c.title, description: c.description, alternates: { canonical: `/${page}` }, ...(c.private ? { robots: { index: false } } : {}) };
}

export default async function ContentRoute({ params }: Props) {
  const { page } = await params;
  const c = (CONTENT_PAGES as readonly string[]).includes(page) ? readContent(page, await liveCards(page)) : null;
  if (!c) notFound();
  const html = page === "destinations" ? await liveDestinations(c.html) : page === "destination" ? linkCountries(c.html) : c.html;
  return (
    <Shell nav={c.nav} hero={c.header === "hero"} footer={c.footer} bodyClass={c.body_class || undefined}>
      <JsonLdRaw json={c.jsonld ?? ""} />
      <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />
      {c.js.map((j) => <script key={j} src={`/assets/${j}.js`} defer />)}
    </Shell>
  );
}
