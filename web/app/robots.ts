import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { SITE } from "@/components/JsonLd";

export const dynamic = "force-dynamic";

// Private pages are kept out with noindex (Google must be allowed to crawl a page to see it).
// While in preview mode every page is noindex and the sitemap isn't advertised.
// Search engines and AI search tools we name so there is no doubt they may read the public pages.
const WELCOME = ["Googlebot", "Google-Extended", "Bingbot", "Applebot", "OAI-SearchBot", "GPTBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot"];

export default function robots(): MetadataRoute.Robots {
  const rule = { allow: "/", disallow: ["/api/", "/auth/"] };
  return {
    rules: [{ userAgent: "*", ...rule }, { userAgent: WELCOME, ...rule }],
    ...(env.previewMode ? {} : { sitemap: `${SITE}/sitemap.xml` }),
  };
}
