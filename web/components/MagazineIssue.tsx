import { photo } from "@/lib/photo.ts";
import type { Issue, MagPage } from "@/lib/magazine";

const paras = (s?: string) => (s ?? "").split(/\n{2,}/).filter(Boolean).map((p, i) => <p key={i}>{p}</p>);
const pageTitle = (p: MagPage) => p.layout === "ad" ? `Advertisement: ${p.ad?.advertiser ?? ""}` : p.content.title ?? (p.layout === "cover" ? "Cover" : p.layout === "back" ? "Back cover" : p.content.kicker ?? "Page");

/** One issue as magazine pages. Uses the same markup as the preview so /assets/magazine.js can turn the pages. */
export function MagazineIssue({ issue, pages }: { issue: Issue; pages: MagPage[] }) {
  const contents = pages.filter((p) => !["cover", "contents", "back", "ad"].includes(p.layout) && p.content.title);
  const link = (p: MagPage) => {
    const href = p.content.link || (p.article ? `/journal/${p.article.slug}` : p.host ? `/hosts/${p.host.slug}` : "");
    return href ? <a className={`mag-link${p.layout === "photo" ? " light" : ""}`} href={href}>{p.content.link_label || (p.host ? `Meet ${p.host.name} →` : "Read more →")}</a> : null;
  };
  return (
    <div className="mag-reader" data-mag tabIndex={0} aria-roledescription="magazine" aria-label={`Issue ${issue.number}, use the arrow keys to turn pages`}>
      <div className="mag-book">
        {pages.map((p) => {
          const c = p.content;
          switch (p.layout) {
            case "cover":
              return (
                <article key={p.id} className="mag-page mag-cover" data-title="Cover">
                  {(c.image || issue.cover_url) && <img {...photo(c.image || issue.cover_url!, "(max-width: 700px) 92vw, 640px", "3:4")} alt="" />}
                  <div className="mag-masthead"><span className="logo-word" role="img" aria-label="Find Yoga Retreats" /><b>Slow Miles</b></div>
                  <p className="mag-issue">Issue {issue.number} · {issue.title}</p>
                  <ul className="mag-coverlines">{(c.coverlines ?? []).map((l, i) => <li key={i}><b>{l.title}</b> {l.text}</li>)}</ul>
                </article>
              );
            case "contents":
              return (
                <article key={p.id} className="mag-page mag-contents" data-title="Contents">
                  <h3 className="mag-kicker">In this issue</h3>
                  <ol className="mag-toc">{contents.map((x) => <li key={x.id}><span>{x.content.title}</span><b>{x.position}</b></li>)}</ol>
                  {c.body && <div className="mag-letter"><h4>{c.title || "From the editor"}</h4>{paras(c.body)}{c.by && <p className="mag-sign">{c.by}</p>}</div>}
                </article>
              );
            case "photo":
              return (
                <article key={p.id} className="mag-page mag-photo" data-title={pageTitle(p)}>
                  {c.image && <img {...photo(c.image, "(max-width: 700px) 92vw, 640px", "3:4")} alt={c.caption ?? ""} />}
                  {c.title || c.body
                    ? <div className="mag-overlay">{c.kicker && <p className="mag-kicker">{c.kicker}</p>}{c.title && <h3>{c.title}</h3>}{paras(c.body)}{link(p)}</div>
                    : c.caption && <p className="mag-caption">{c.caption}</p>}
                </article>
              );
            case "quote":
              return (
                <article key={p.id} className="mag-page mag-quote" data-title={c.kicker || "Quote"}>
                  {c.kicker && <p className="mag-kicker">{c.kicker}</p>}
                  <blockquote>{c.quote}</blockquote>{c.by && <p className="mag-sign">{c.by}</p>}
                </article>
              );
            case "list":
              return (
                <article key={p.id} className="mag-page mag-list" data-title={pageTitle(p)}>
                  {c.kicker && <p className="mag-kicker">{c.kicker}</p>}{c.title && <h3>{c.title}</h3>}
                  <ul>{(c.items ?? []).map((x, i) => <li key={i}>{x}</li>)}</ul>{c.body && <p className="small">{c.body}</p>}{link(p)}
                </article>
              );
            case "ad":
              return (
                <article key={p.id} className="mag-page mag-ad" data-title={pageTitle(p)}>
                  <p className="mag-ad-label">Advertisement</p>
                  {p.ad?.image_url && <img {...photo(p.ad.image_url, "(max-width: 700px) 92vw, 640px")} alt="" />}
                  <div className="mag-ad-body">
                    <p className="mag-kicker">{p.ad?.advertiser}</p>
                    {p.ad?.headline && <h3>{p.ad.headline}</h3>}
                    {paras(p.ad?.body ?? undefined)}
                    {p.ad?.link_url && <a className="mag-link" href={p.ad.link_url} rel="sponsored noopener" target="_blank">Find out more →</a>}
                  </div>
                </article>
              );
            case "back":
              return (
                <article key={p.id} className="mag-page mag-back" data-title="Back cover">
                  <div>{c.kicker && <p className="mag-kicker">{c.kicker}</p>}{c.title && <h3>{c.title}</h3>}{paras(c.body)}<a className="btn btn-primary" href={c.link || "/search"}>{c.link_label || "Search retreats"}</a></div>
                  <span className="mag-mark"><span className="logo-word" role="img" aria-label="Find Yoga Retreats" /></span>
                </article>
              );
            default:
              return (
                <article key={p.id} className="mag-page mag-text" data-title={pageTitle(p)}>
                  {c.kicker && <p className="mag-kicker">{c.kicker}</p>}{c.title && <h3>{c.title}</h3>}
                  {c.standfirst && <p className="mag-standfirst">{c.standfirst}</p>}
                  {paras(c.body)}{c.quote && <blockquote>{c.quote}</blockquote>}{link(p)}
                </article>
              );
          }
        })}
      </div>
      <button type="button" className="mag-nav prev" data-mag-prev aria-label="Previous page">‹</button>
      <button type="button" className="mag-nav next" data-mag-next aria-label="Next page">›</button>
    </div>
  );
}

export function MagazineBar() {
  return (
    <div className="mag-bar">
      <span className="mag-count" data-mag-count aria-live="polite">Cover</span>
      <div className="mag-thumbs" data-mag-thumbs aria-label="Jump to a page" />
      <button type="button" className="btn btn-outline btn-sm" data-mag-full>Full screen</button>
    </div>
  );
}
