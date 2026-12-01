
// schema.org structured data. The site-wide Organization and WebSite live in the root layout;
// pages add their own nodes and link to them by @id.
export const SITE = "https://findyogaretreats.com";
export const ids = { org: `${SITE}/#organization`, website: `${SITE}/#website` };
const abs = (path: string) => (path.startsWith("http") ? path : `${SITE}${path}`);

export function JsonLd({ data }: { data: object | object[] }) {
  const graph = Array.isArray(data) ? data : [data];
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c") }} />;
}

/** Raw JSON-LD string (from content pages exported by build.py). */
export function JsonLdRaw({ json }: { json: string }) {
  if (!json) return null;
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json.replace(/</g, "\\u003c") }} />;
}

export function breadcrumb(path: string, trail: [string, string][]) {
  const items: [string, string][] = [["Home", "/"], ...trail];
  return {
    "@type": "BreadcrumbList", "@id": `${abs(path)}#breadcrumb`,
    itemListElement: items.map(([name, p], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(p) })),
  };
}

export function webPage(path: string, o: { type?: string; name: string; description?: string; image?: string; mainEntity?: string; breadcrumb?: boolean }) {
  return {
    "@type": o.type ?? "WebPage", "@id": `${abs(path)}#webpage`, url: abs(path), name: o.name, description: o.description, inLanguage: "en-GB",
    isPartOf: { "@id": ids.website }, ...(o.image ? { primaryImageOfPage: { "@type": "ImageObject", url: o.image } } : {}),
    ...(o.breadcrumb !== false ? { breadcrumb: { "@id": `${abs(path)}#breadcrumb` } } : {}),
    ...(o.mainEntity ? { mainEntity: { "@id": o.mainEntity } } : {}),
  };
}

export function itemList(path: string, name: string, items: { name: string; url: string }[]) {
  return { "@type": "ItemList", "@id": `${abs(path)}#list`, name, itemListElement: items.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.name, url: abs(x.url) })) };
}

export function siteGraph() {
  return [
    { "@type": "Organization", "@id": ids.org, name: "FindYogaRetreats", url: `${SITE}/`, logo: { "@type": "ImageObject", url: `${SITE}/icons/icon-512.png` },
      description: "A marketplace to find and book yoga retreats, with honest prices, plain-number cancellation terms and verified hosts." },
    { "@type": "WebSite", "@id": ids.website, url: `${SITE}/`, name: "FindYogaRetreats", inLanguage: "en-GB", publisher: { "@id": ids.org },
      potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${SITE}/search?q={search_term_string}` }, "query-input": "required name=search_term_string" } },
  ];
}
