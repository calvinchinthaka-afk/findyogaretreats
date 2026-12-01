import { notFound } from "next/navigation";
import { MagazineIssue } from "@/components/MagazineIssue";
import { getViewer, isModerator } from "@/lib/auth";
import { loadIssue } from "@/lib/magazine";

export const metadata = { title: "Magazine PDF | FindYogaRetreats", robots: { index: false } };

/** One magazine page per A4 sheet. Use the browser's Print → Save as PDF; moderators upload the result. */
export default async function PrintIssue({ params }: { params: Promise<{ issue: string }> }) {
  const { issue: slug } = await params;
  const loaded = await loadIssue(slug, isModerator(await getViewer()));
  if (!loaded) notFound();
  return (
    <>
      <style>{"@page { size: A4 portrait; margin: 0; } .preview-bar, .site-header, .site-footer, .cookie-banner, .drawer { display: none !important; } body { background: #e9e5dd; }"}</style>
      <div className="print-bar no-print"><button type="button" className="btn btn-dark btn-sm" id="printBtn">Save as PDF</button><span className="small">In the print window choose “Save as PDF”, paper A4, margins None, and tick “Background graphics”.</span></div>
      <script dangerouslySetInnerHTML={{ __html: "document.body.classList.add('printing-mag');document.addEventListener('click',e=>{if(e.target&&e.target.id==='printBtn')window.print()})" }} />
      <div className="mag-print-sheets"><MagazineIssue issue={loaded.issue} pages={loaded.pages} /></div>
    </>
  );
}
