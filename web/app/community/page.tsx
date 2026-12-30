import { single } from "@/lib/params";
import type { Metadata } from "next";
import { JsonLd, SITE, breadcrumb, webPage, itemList } from "@/components/JsonLd";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
import { TOPICS } from "@/lib/community";

export const metadata: Metadata = { title: "Yoga Retreat Questions and Answers | FindYogaRetreats", description: "Ask other guests, hosts and teachers about yoga retreats: going alone, your first retreat, where to go and teacher training. Read the answers or ask your own.", alternates: { canonical: "/community" } };

export default async function Community({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = single(await searchParams);
  let posts: { id: string; title: string; topic: string; created_at: string; accepted_answer_id: string | null; answers: { count: number }[]; author: { first_name: string | null } }[] = [];
  if (isConfigured.supabase()) {
    let q = admin().from("community_posts").select("id, title, topic, created_at, accepted_answer_id, answers:community_answers!community_answers_post_id_fkey(count), author:profiles!community_posts_author_id_fkey(first_name)").eq("status", "live").eq("answers.status", "live").order("created_at", { ascending: false }).limit(sp.show === "unanswered" ? 300 : 60);
    if (sp.topic && Object.hasOwn(TOPICS, sp.topic)) q = q.eq("topic", sp.topic);
    const words = (sp.q ?? "").replace(/[%_,().:*\\"]/g, " ").trim();
    if (words) q = q.or(`title.ilike.%${words}%,body.ilike.%${words}%`);
    posts = ((await q).data ?? []) as unknown as typeof posts;
    if (sp.show === "unanswered") posts = posts.filter((p) => !p.answers[0]?.count).slice(0, 60);
  }
  const link = (o: { topic?: string; show?: string }) => { const u = new URLSearchParams(Object.entries({ topic: o.topic, show: o.show, q: sp.q }).filter((x): x is [string, string] => !!x[1])); return `/community${u.size ? `?${u}` : ""}`; };
  const n = (p: (typeof posts)[number]) => p.answers[0]?.count ?? 0;
  return (
    <Shell nav="community">
      <JsonLd data={[breadcrumb("/community", [["Community", "/community"]]), webPage("/community", { type: "CollectionPage", name: "Yoga retreat community questions and answers", description: "Questions about yoga retreats answered by guests, hosts and teachers." }),
        ...(posts.length ? [itemList("/community", "Questions", posts.map((x) => ({ name: x.title, url: `/community/${x.id}` })))] : [])]} />
      <main className="wrap app-page">
        <div className="pane-head"><div><p className="eyebrow">Community</p><h1>Ask people who’ve been</h1><p className="muted">Real answers from guests, hosts and teachers. No contact details or selling, please.</p></div><div className="row"><a className="btn btn-outline" href="/account/questions">My questions</a><a className="btn btn-primary" href="/community/new"><Icon name="plus" /> Ask a question</a></div></div>
        <form className="search-row" method="get" role="search"><label className="visually-hidden" htmlFor="cq">Search questions</label><input className="input" id="cq" name="q" type="search" defaultValue={sp.q} placeholder="Search questions" />{sp.topic && <input type="hidden" name="topic" value={sp.topic} />}{sp.show && <input type="hidden" name="show" value={sp.show} />}<button className="btn btn-dark">Search</button></form>
        <div className="chips" style={{ marginBottom: 20 }}>
          <a className={`chip${!sp.topic ? " on" : ""}`} href={link({ show: sp.show })}>All</a>
          {Object.entries(TOPICS).map(([k, l]) => <a key={k} className={`chip${sp.topic === k ? " on" : ""}`} href={link({ topic: k, show: sp.show })}>{l}</a>)}
          <a className={`chip${sp.show === "unanswered" ? " on" : ""}`} href={link({ topic: sp.topic, show: sp.show === "unanswered" ? undefined : "unanswered" })}>Needs an answer</a>
        </div>
        {posts.length ? <div className="panel" style={{ padding: 0 }}>{posts.map((p) => (
          <a key={p.id} href={`/community/${p.id}`} className="thread">
            <div><strong>{p.title}</strong><small>{n(p) === 1 ? "1 answer" : `${n(p)} answers`} · {TOPICS[p.topic]} · asked by {p.author?.first_name ?? "a guest"} on {new Date(p.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</small></div>
          </a>))}</div> : <div className="empty"><h2>{sp.show === "unanswered" ? "Everything has an answer" : sp.q || sp.topic ? "Nothing found" : "No questions yet"}</h2><p>{sp.show === "unanswered" ? "Look at all the questions, or ask your own." : sp.q || sp.topic ? "Try another word or topic, or ask it yourself." : "Be the first to ask."}</p></div>}
      </main>
    </Shell>
  );
}
