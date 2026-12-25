import type { Inline, ParsedArticle } from "@/lib/article.ts";

const Text = ({ parts }: { parts: Inline[] }) => <>{parts.map((p, i) => (p.href ? <a key={i} href={p.href}>{p.text}</a> : p.text))}</>;

export function ShortAnswer({ a }: { a: ParsedArticle }) {
  return a.question && a.answer ? <div className="short-answer"><h2>{a.question}</h2><p><Text parts={a.answer} /></p></div> : null;
}

/** Article body. The text format is described in lib/article.ts. */
export function ArticleBody({ a }: { a: ParsedArticle }) {
  return (
    <div className="prose">
      {a.blocks.map((b, i) => {
        if (b.type === "table") return (
          <div className="table-wrap" key={i}><table className="data-table weather-table">
            <thead><tr>{b.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody>
          </table></div>
        );
        if (b.type === "list") return <ul key={i}>{b.items.map((x, j) => <li key={j}><Text parts={x} /></li>)}</ul>;
        if (b.type === "h2") return <h2 key={i}><Text parts={b.parts} /></h2>;
        if (b.type === "h3") return <h3 key={i}><Text parts={b.parts} /></h3>;
        if (b.type === "quote") return <blockquote key={i}><Text parts={b.parts} /></blockquote>;
        return <p key={i}><Text parts={b.parts} /></p>;
      })}
    </div>
  );
}

export function ArticleFaqs({ a }: { a: ParsedArticle }) {
  if (!a.faqs.length) return null;
  return (
    <section className="faq article-faq" aria-labelledby="articleFaq" style={{ padding: 0 }}>
      <h2 id="articleFaq">Frequently asked questions</h2>
      {a.faqs.map((f) => <details key={f.q}><summary>{f.q}</summary><p><Text parts={f.a} /></p></details>)}
    </section>
  );
}

export const KIND_LABEL: Record<string, string> = {
  story: "Guest story", spotlight: "Teacher spotlight", guide: "Destination guide", graduate: "First retreat",
  host_of_season: "Host of the season", beginner: "Beginner advice", sponsored: "Sponsored",
};
