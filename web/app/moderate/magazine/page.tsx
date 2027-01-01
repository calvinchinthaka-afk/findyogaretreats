import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { KIND_LABEL } from "@/components/Article";
import { requireArea } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { saveArticle, setArticleStatus } from "@/app/actions/moderate";
import { MagUpload } from "@/components/MagUpload";
import { ShareButton } from "@/components/ShareButton";

export const metadata = { title: "Magazine | FindYogaRetreats", robots: { index: false } };
type A = { id: string; slug: string; title: string; excerpt: string | null; body: string; cover_url: string | null; kind: string; author_name: string | null; host_id: string | null; status: string; featured: boolean; published_at: string | null };

export default async function ModMagazine({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireArea("magazine");
  const sp = await searchParams;
  const db = admin();
  const [{ data }, { data: hosts }] = await Promise.all([db.from("articles").select("*").order("created_at", { ascending: false }), db.from("hosts").select("id, name").order("name")]);
  const list = (data ?? []) as A[];
  const a = sp.edit ? list.find((x) => x.id === sp.edit) : undefined;
  return (
    <ModShell viewer={v} current="/moderate/magazine">
      <div className="dash-top"><h1>Journal articles</h1><a className="btn btn-primary btn-sm" href="/moderate/magazine?new=1">New article</a></div>
      {sp.saved && <p className="notice">Saved.</p>}
      {sp.error && <p className="notice error">{sp.error === "picture" ? "That picture is on another site. Upload it here instead, so it’s small and safe to show." : "Please add a title."}</p>}
      {(sp.new || a) && (
        <form action={saveArticle} className="panel stack" style={{ marginBottom: 20 }}>
          <input type="hidden" name="id" value={a?.id ?? ""} />
          <div className="fld"><label>Title</label><input name="title" required defaultValue={a?.title} /></div>
          <div className="form-grid">
            <div className="fld"><label>Type</label><select name="kind" defaultValue={a?.kind ?? "story"}>{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            <div className="fld"><label>Author</label><input name="author_name" defaultValue={a?.author_name ?? ""} /></div>
            <div className="fld"><label>Featured host (gets the magazine badge)</label><select name="host_id" defaultValue={a?.host_id ?? ""}><option value="">None</option>{(hosts ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></div>
            <div className="fld"><label>Cover picture on this site</label><input name="cover_url" defaultValue={a?.cover_url ?? ""} /></div>
            <div className="fld"><label>Or upload a new cover</label><MagUpload name="cover_upload" accept="image/*" folder="journal" /></div>
          </div>
          <div className="fld"><label>Standfirst</label><input name="excerpt" defaultValue={a?.excerpt ?? ""} /></div>
          <div className="fld"><label>Body</label><textarea name="body" style={{ minHeight: 320 }} defaultValue={a?.body ?? ""} /><span className="hint">Leave a blank line between paragraphs. “## ” starts a heading, “&gt; ” a quote, “- ” a list. Links: [words](https://address). At the very top you can add “Photo: what the cover shows” and “Updated: 2026-12-25”. For the short answer, write “Question: …” and on the next line “Answer: …” (40–60 words). For questions at the end, write “Q: …” and on the next line “A: …”. Sponsored pieces are labelled automatically.</span></div>
          <div className="row"><label className="check"><input type="checkbox" name="featured" defaultChecked={a?.featured} /> Lead story</label>
            <select name="status" className="input" defaultValue={a?.status ?? "draft"}><option value="draft">Draft</option><option value="published">Published</option></select>
            <button className="btn btn-dark" type="submit">Save</button>{a && <a className="btn btn-outline" href={`/journal/${a.slug}`} target="_blank">Preview</a>}</div>
        </form>
      )}
      <div className="panel"><div className="table-wrap"><table className="data-table">
        <thead><tr><th>Title</th><th>Type</th><th>Status</th><th></th></tr></thead>
        <tbody>{list.map((x) => <tr key={x.id}><td>{x.title}{x.featured && <span className="badge green"> lead</span>}</td><td>{KIND_LABEL[x.kind]}</td><td><div className="row" style={{ gap: 6, alignItems: "center" }}><StatusBadge status={x.status === "published" ? "live" : "draft"} />
          <form action={setArticleStatus}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="publish" value={x.status === "published" ? "0" : "1"} /><button className="btn btn-ghost btn-sm" type="submit">{x.status === "published" ? "Unpublish" : "Publish"}</button></form></div></td>
          <td><div className="row" style={{ gap: 6 }}><a className="btn btn-outline btn-sm" href={`/moderate/magazine?edit=${x.id}`}>Edit</a>{x.status === "published" && <><a className="btn btn-ghost btn-sm" href={`/journal/${x.slug}`} target="_blank">View</a><ShareButton url={`/journal/${x.slug}`} title={x.title} /></>}</div></td></tr>)}</tbody>
      </table></div></div>
    </ModShell>
  );
}
