import { asset } from "@/lib/asset";
import type { Metadata } from "next";
import { readFileSync } from "node:fs";
import path from "node:path";
import { env } from "@/lib/env";
import { JsonLd, siteGraph } from "@/components/JsonLd";
import { shared } from "@/lib/seo.ts";
import { Figtree, Newsreader } from "next/font/google";

// Fetched once when the site is built and served from our own address, so no page waits for Google.
// The heading font is large (130 KB): it follows the styles instead of competing with them on slow phones.
const serif = Newsreader({ subsets: ["latin"], axes: ["opsz"], preload: false, variable: "--font-serif" });
// Italics are rare, so they load only on pages that use them.
const italic = Newsreader({ subsets: ["latin"], axes: ["opsz"], style: "italic", preload: false, variable: "--font-serif-italic" });
const sans = Figtree({ subsets: ["latin"], variable: "--font-sans" });

// Every page shows who is signed in, so pages render per request.
export const dynamic = "force-dynamic";

const sprite = readFileSync(path.join(process.cwd(), "content", "sprite.svg"), "utf8");

export const metadata: Metadata = {
  metadataBase: new URL(env.siteUrl),
  title: "FindYogaRetreats: honest yoga retreat booking",
  description: "Search, compare and book yoga retreats with real prices and clear cancellation terms.",
  icons: { icon: "/assets/favicon.svg", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Yoga Retreats", statusBarStyle: "default" },
  robots: env.previewMode ? { index: false, follow: false } : undefined,
  openGraph: shared(),
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${serif.variable} ${italic.variable} ${sans.variable}`}>
      <head>
        <link rel="stylesheet" href={asset("styles.css")} />
        <link rel="stylesheet" href={asset("pages.css")} />
        <link rel="stylesheet" href={asset("retreat.css")} />
        <link rel="stylesheet" href={asset("app.css")} />
        <meta name="theme-color" content="#33383c" />
        <script dangerouslySetInnerHTML={{ __html: `window.FYR_GA_ID=${JSON.stringify(env.gaId)};window.FYR_FORMS=true;` }} />
      </head>
      <body className={env.previewMode ? "preview" : undefined}>
        <JsonLd data={siteGraph()} />
        <div dangerouslySetInnerHTML={{ __html: sprite }} />
        {children}
        <script src={asset("consent.js")} defer />
        <script src={asset("main.js")} defer />
        {process.env.NODE_ENV === "production" && <script dangerouslySetInnerHTML={{ __html: "if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))" }} />}
      </body>
    </html>
  );
}
