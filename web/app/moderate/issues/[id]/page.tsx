import { redirect } from "next/navigation";
import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { MagUpload } from "@/components/MagUpload";
import { requireArea } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { saveIssue, setPdf, addPage, savePage, publishIssue } from "@/app/actions/issues";
import { LAYOUTS, type Issue, type PageContent, type PageLayout } from "@/lib/magazine";

export const metadata = { title: "Edit issue | FindYogaRetreats", robots: { index: false } };

// Which fields each page type uses.
const FIELDS: Record<PageLayout, string[]> = {
  cover: ["image", "coverlines"], contents: ["title", "body", "by"], feature: ["kicker", "title", "standfirst", "body", "quote", "link", "link_label"],
  photo: ["image", "caption", "kicker", "title", "body", "link", "link_label"], quote: ["kicker", "quote", "by"], list: ["kicker", "title", "items", "body", "link", "link_label"],
  ad: [], back: ["kicker", "title", "body", "link", "link_label"],
};
const LABEL: Record<string, string> = {
  kicker: "Small heading above the title", title: "Title", standfirst: "Standfirst (intro line)", body: "Text (blank line between paragraphs)", image: "Picture on this site",
  caption: "Caption", quote: "Quote", by: "Who said it / signed by", items: "List items (one per line)", link: "Link (e.g. /retreats/… or /journal/…)", link_label: "Link text",
  coverlines: "Cover lines (one per line: Title | text)",
};
const LONG = new Set(["body", "items", "coverlines", "quote"]);

export default async function EditIssue({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireArea("magazine");
  const { id } = await params;
  const sp = await searchParams;
  const db = admin();
  const { data: issue } = await db.from("magazine_issues").select("*").eq("id", id).maybeSingle<Issue>();
  if (!issue) redirect("/moderate/issues");
  const [{ data: pages }, { data: hosts }, { data: articles }, { data: ads }] = await Promise.all([
    db.from("magazine_pages").select("*").eq("issue_id", id).order("position"),
    db.from("hosts").select("id, name").eq("verification_status", "verified").order("name"),
    db.from("articles").select("id, title").eq("status", "published").order("published_at", { ascending: false }).limit(100),
    db.from("magazine_ads").select("id, advertiser, size, status").in("status", ["booked", "ready", "live"]),
  ]);
  const value = (c: PageContent, k: string) => k === "items" ? (c.items ?? []).join("\n") : k === "coverlines" ? (c.coverlines ?? []).map((l) => `${l.title} | ${l.text}`).join("\n") : String((c as Record<string, unknown>)[k] ?? "");
  const NOTE: Record<string, string> = { "1": "Saved.", pdf: "PDF saved.", published: "Published. Featured hosts and readers on the list have been emailed (first publish only).", unpublished: "Back to draft." };
  return (
    <ModShell viewer={v} current="/moderate/issues">
      <div className="pane-head"><div><p className="eyebrow" style={{ marginBottom: 4 }}>Magazine</p><h1>Issue {issue.number}: {issue.title}</h1>
        <div className="status-line"><StatusBadge status={issue.status === "published" ? "live" : "draft"} /><a href={`/magazine/${issue.slug}`} target="_blank" style={{ textDecoration: "underline" }}>Preview</a><a href={`/magazine/${issue.slug}/print`} target="_blank" style={{ textDecoration: "underline" }}>Print view (make the PDF)</a></div></div>
        <form action={publishIssue}><input type="hidden" name="id" value={issue.id} />{issue.status === "published"
          ? <button className="btn btn-outline btn-sm" name="intent" value="unpublish">Unpublish</button>
          : <button className="btn btn-primary btn-sm" name="intent" value="publish">Publish issue</button>}</form></div>
      {sp.saved && <p className="notice">{NOTE[sp.saved] ?? "Saved."}</p>}
      {sp.error === "picture" && <p className="notice error">That picture is on another site. Upload it here instead, so it’s small and safe to show.</p>}
      {sp.error === "pdf" && <p className="notice error">Please upload a PDF first.</p>}
      <div className="dash-grid">
        <form action={saveIssue} className="panel stack">
          <h2>Issue details</h2><input type="hidden" name="id" value={issue.id} />
          <div className="fld"><label>Title (season)</label><input name="title" defaultValue={issue.title} /></div>
          <div className="fld"><label>Description (shown on the magazine page and in search)</label><textarea name="description" defaultValue={issue.description ?? ""} /></div>
          <div className="fld"><label>Cover picture on this site</label><input name="cover_url" defaultValue={issue.cover_url ?? ""} /></div>
          <div className="fld"><label>Or upload a new cover</label><MagUpload name="cover_upload" accept="image/*" folder={issue.slug} /></div>
          <button className="btn btn-dark btn-sm" style={{ justifySelf: "start" }}>Save details</button>
        </form>
        <form action={setPdf} className="panel stack">
          <h2>Downloadable PDF</h2><input type="hidden" name="id" value={issue.id} />
          <p className="small muted" style={{ margin: 0 }}>Open the print view, choose “Save as PDF” (A4, no margins, background graphics on), then upload it here. Readers get it after leaving their email. Until then they get the print view.</p>
          {issue.pdf_url && <p className="small">Current: <a href={issue.pdf_url} target="_blank" rel="noopener noreferrer">open PDF</a> · {issue.downloads} downloads</p>}
          <MagUpload name="pdf_url" accept="application/pdf" folder={issue.slug} />
          <div className="row"><button className="btn btn-dark btn-sm" name="intent" value="save">Save PDF</button>{issue.pdf_url && <button className="btn btn-outline btn-sm" name="intent" value="remove">Remove</button>}</div>
        </form>
      </div>
      <h2 className="mt-3">Pages</h2>
      {(pages ?? []).map((pg) => {
        const c = pg.content as PageContent;
        const layout = pg.layout as PageLayout;
        return (
          <form key={pg.id} id={`p-${pg.id}`} action={savePage} className="panel stack mt-1">
            <input type="hidden" name="issue_id" value={issue.id} /><input type="hidden" name="id" value={pg.id} />
            <div className="row between"><b>Page {pg.position} · {LAYOUTS[layout]}</b>
              <div className="row"><label className="small">Position <input className="input" name="position" type="number" min={0} defaultValue={pg.position} style={{ width: 70 }} /></label></div></div>
            <div className="form-grid">
              {FIELDS[layout].map((k) => (
                <div key={k} className={`fld${LONG.has(k) ? " full" : ""}`}><label>{LABEL[k]}</label>
                  {LONG.has(k) ? <textarea name={k} defaultValue={value(c, k)} style={{ minHeight: k === "body" ? 160 : 90 }} /> : <input name={k} defaultValue={value(c, k)} />}
                  {k === "image" && <MagUpload name="image_upload" accept="image/*" folder={issue.slug} />}</div>
              ))}
              {layout === "ad" ? (
                <div className="fld full"><label>Advert</label><select name="ad_id" defaultValue={pg.ad_id ?? ""}><option value="">Choose a booked advert</option>{(ads ?? []).map((a) => <option key={a.id} value={a.id}>{a.advertiser} · {a.size} · {a.status}</option>)}</select>
                  <span className="hint">Adverts are booked on the <a href="/moderate/ads">ads desk</a>. They’re always labelled “Advertisement”.</span></div>
              ) : !["cover", "contents", "back"].includes(layout) && (
                <>
                  <div className="fld"><label>Featured host (gets the “As seen in” badge)</label><select name="host_id" defaultValue={pg.host_id ?? ""}><option value="">None</option>{(hosts ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></div>
                  <div className="fld"><label>Longer Journal article</label><select name="article_id" defaultValue={pg.article_id ?? ""}><option value="">None</option>{(articles ?? []).map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</select></div>
                </>
              )}
            </div>
            <div className="row"><button className="btn btn-dark btn-sm" name="intent" value="save">Save page</button>{!["cover"].includes(layout) && <button className="btn btn-outline btn-sm" name="intent" value="delete">Delete page</button>}</div>
          </form>
        );
      })}
      <form action={addPage} className="panel row mt-2">
        <input type="hidden" name="issue_id" value={issue.id} />
        <div className="fld" style={{ flex: 1 }}><label htmlFor="lay">Add a page</label><select id="lay" name="layout" defaultValue="feature">{(["feature", "photo", "quote", "list", "ad"] as PageLayout[]).map((l) => <option key={l} value={l}>{LAYOUTS[l]}</option>)}</select></div>
        <button className="btn btn-primary" type="submit" style={{ alignSelf: "end" }}>Add page</button>
      </form>
    </ModShell>
  );
}
