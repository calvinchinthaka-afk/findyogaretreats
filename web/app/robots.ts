import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { SITE } from "@/components/JsonLd";

export const dynamic = "force-dynamic";

// Private pages are kept out with noindex (Google must be allowed to crawl a page to see it).
// While in preview mode every page is noindex and the sitemap isn't advertised.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/auth/"] }],
    ...(env.previewMode ? {} : { sitemap: `${SITE}/sitemap.xml` }),
  };
}
