import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { RetreatCard } from "@/components/RetreatCard";
import { TeacherCard } from "@/components/TeacherCard";
import { ArticleCard } from "@/components/ArticleCard";
import { ShareButton } from "@/components/ShareButton";
import { Icon } from "@/components/Icon";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
import { loadSaved } from "@/lib/saved-things";

type Props = { params: Promise<{ token: string }> };
const load = cache(async (token: string) => {
  if (!isConfigured.supabase() || !/^[\w-]{20,40}$/.test(token)) return null;
  return (await admin().from("shared_lists").select("name, user_id").eq("token", token).maybeSingle<{ name: string; user_id: string }>()).data;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await load((await params).token);
  // Private to whoever has the link: search engines and other sites are told nothing about it.
  return { title: l ? `${l.name} | FindYogaRetreats` : "List not found", description: "A list of yoga retreats and teachers, shared from FindYogaRetreats.", robots: { index: false, follow: false }, referrer: "same-origin" };
}

export default async function SharedList({ params }: Props) {
  const { token } = await params;
  const l = await load(token);
  if (!l) notFound();
  const db = admin();
  const ids = async (table: string, col: string) => (((await db.from(table).select(col).eq("user_id", l.user_id).order("created_at", { ascending: false }).limit(200)).data ?? []) as unknown as Record<string, string>[]).map((x) => x[col]);
  const [retreat, teacher, article] = await Promise.all([ids("wishlist_items", "retreat_id"), ids("saved_teachers", "teacher_id"), ids("saved_articles", "article_id")]);
  const { retreats, teachers, articles } = await loadSaved({ retreat, teacher, article });
  const empty = !(retreats.length + teachers.length + articles.length);
  return (
    <Shell>
      <main className="wrap app-page">
        <div className="pane-head"><div><p className="eyebrow">A shared list</p><h1>{l.name}</h1><p className="muted" style={{ margin: "6px 0 0" }}>Prices and dates are up to date. Tap a heart to keep something on your own wishlist.</p></div>
          <div className="row">{retreats.length > 1 && <a className="btn btn-outline btn-sm" href={`/compare?ids=${retreats.slice(0, 3).map((r) => r.id).join(",")}`}><Icon name="compare" /> Compare{retreats.length > 3 ? " the first 3" : ""}</a>}<ShareButton url={`/lists/${token}`} title={l.name} icon /></div></div>
        {empty && <div className="empty"><h2>This list is empty right now</h2><p>The retreats on it may have been removed.</p><a className="btn btn-dark" href="/search">Find a retreat</a></div>}
        {retreats.length > 0 && <section className="saved-group"><h2>Retreats</h2><div className="cards">{retreats.map((r) => <RetreatCard key={r.id} r={r} />)}</div></section>}
        {teachers.length > 0 && <section className="saved-group"><h2>Teachers</h2><div className="teacher-grid">{teachers.map((t) => <TeacherCard key={t.id} t={t} />)}</div></section>}
        {articles.length > 0 && <section className="saved-group"><h2>Guides and stories</h2><div className="cards">{articles.map((a) => <ArticleCard key={a.id} a={a} />)}</div></section>}
      </main>
    </Shell>
  );
}
