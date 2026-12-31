import { photo, CARD } from "@/lib/photo.ts";
import { KIND_LABEL } from "./Article";
import { SaveButton } from "./SaveButton";

export function ArticleCard({ a }: { a: { id: string; slug: string; title: string; excerpt: string | null; cover_url: string | null; kind: string } }) {
  return (
    <article className="card">
      {a.cover_url && <div className="card-media"><img loading="lazy" {...photo(a.cover_url, CARD, "4:3")} alt="" /><SaveButton kind="article" id={a.id} name={a.title} round /></div>}
      <div className="card-body"><div className="card-meta"><span>{KIND_LABEL[a.kind] ?? "Journal"}</span></div><h3><a href={`/journal/${a.slug}`}>{a.title}</a></h3>{a.excerpt && <p className="small muted" style={{ margin: 0 }}>{a.excerpt}</p>}</div>
    </article>
  );
}
