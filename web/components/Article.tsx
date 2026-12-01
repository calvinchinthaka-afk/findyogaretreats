/** Article body: paragraphs split by blank lines; lines starting "## " are headings, "> " quotes. */
export function ArticleBody({ body }: { body: string }) {
  return (
    <div className="prose">
      {body.split(/\n{2,}/).map((block, i) => {
        const t = block.trim();
        if (t.startsWith("## ")) return <h2 key={i}>{t.slice(3)}</h2>;
        if (t.startsWith("> ")) return <blockquote key={i}>{t.slice(2)}</blockquote>;
        return <p key={i}>{t}</p>;
      })}
    </div>
  );
}

export const KIND_LABEL: Record<string, string> = {
  story: "Guest story", spotlight: "Teacher spotlight", guide: "Destination guide", graduate: "First retreat",
  host_of_season: "Host of the season", beginner: "Beginner advice", sponsored: "Sponsored",
};
