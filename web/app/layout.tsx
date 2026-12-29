import { asset } from "@/lib/asset";
import type { Metadata } from "next";
import { readFileSync } from "node:fs";
import path from "node:path";
import { env } from "@/lib/env";
import { JsonLd, siteGraph } from "@/components/JsonLd";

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
  openGraph: {
    siteName: "FindYogaRetreats", type: "website", locale: "en_GB",
    images: [{ url: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=1200&h=630&q=75", width: 1200, height: 630, alt: "Woman practising yoga at sunset" }],
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300..500;1,6..72,300&family=Figtree:wght@400;500;600&display=swap" rel="stylesheet" />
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
