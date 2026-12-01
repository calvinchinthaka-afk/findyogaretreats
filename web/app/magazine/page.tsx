import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { JsonLdRaw } from "@/components/JsonLd";
import { readContent } from "@/lib/content";

// The quarterly Magazine: a page-turning issue (from ../src/magazine.html, reader in /assets/magazine.js).
// Weekly articles live in the Journal (/journal).
const c = readContent("magazine")!;

export const metadata: Metadata = { title: c.title, description: c.description, alternates: { canonical: "/magazine" } };

export default function Magazine() {
  return (
    <Shell nav="magazine">
      <JsonLdRaw json={c.jsonld ?? ""} />
      <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: c.html }} />
      <script src="/assets/magazine.js" defer />
    </Shell>
  );
}
