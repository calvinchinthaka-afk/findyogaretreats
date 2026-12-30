import { after } from "next/server";
import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { TOPICS } from "@/lib/community";
import { longDate } from "@/lib/format";

export const metadata = { title: "My questions | FindYogaRetreats", robots: { index: false } };

type Post = { id: string; title: string; topic: string; status: string; created_at: string; answers: { created_at: string; author_id: string; status: string }[] };
type Mine = { id: string; body: string; status: string; created_at: string; post: { id: string; title: string } | null };

/** What this person has asked and answered in the community, with new answers marked. */
export default async function MyQuestions() {
  const v = await requireViewer("/account/questions");
  const db = admin();
  const [{ data: posts }, { data: mine }] = await Promise.all([
    db.from("community_posts").select("id, title, topic, status, created_at, answers:community_answers!community_answers_post_id_fkey(created_at, author_id, status)").eq("author_id", v.id).neq("status", "removed").order("created_at", { ascending: false }).limit(100),
    db.from("community_answers").select("id, body, status, created_at, post:community_posts!community_answers_post_id_fkey(id, title)").eq("author_id", v.id).neq("status", "removed").order("created_at", { ascending: false }).limit(50),
  ]);
  const seen = v.profile.answers_seen_at ?? "";
  const asked = ((posts ?? []) as unknown as Post[]).map((p) => { const live = p.answers.filter((a) => a.status === "live"); return { ...p, count: live.length, fresh: live.filter((a) => a.author_id !== v.id && Date.parse(a.created_at) > (Date.parse(seen) || 0)).length }; }).sort((a, b) => Number(b.fresh > 0) - Number(a.fresh > 0));
  const answered = ((mine ?? []) as unknown as Mine[]).filter((a) => a.post);
  // Mark as seen once the page has gone out, so this visit still shows what's new.
  const now = new Date().toISOString();
  after(async () => { await db.from("profiles").update({ answers_seen_at: now }).eq("id", v.id); });
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/account/questions" area="account" />
        <main>
          <div className="pane-head"><h1>My questions</h1><a className="btn btn-primary btn-sm" href="/community/new"><Icon name="plus" /> Ask a question</a></div>
          {asked.length ? <div className="panel" style={{ padding: 0 }}>{asked.map((p) => (
            <a key={p.id} href={`/community/${p.id}#answers`} className={`thread${p.fresh ? " unread" : ""}`}><div><strong>{p.title}</strong><small>{p.status === "flagged" ? "Held for review" : p.count === 1 ? "1 answer" : `${p.count} answers`}, {TOPICS[p.topic]?.toLowerCase()}, asked {longDate(p.created_at.slice(0, 10))}</small></div>{p.fresh > 0 && <span className="count">{p.fresh} new</span>}</a>))}</div>
            : <div className="empty"><div className="ico-circle"><Icon name="chat" /></div><h2>You haven’t asked anything yet</h2><p>Guests, hosts and teachers answer questions about going alone, first retreats and where to go.</p><a className="btn btn-dark" href="/community">See what others asked</a></div>}
          {answered.length > 0 && <><h2 className="mt-3">Your answers</h2><div className="panel" style={{ padding: 0 }}>{answered.map((a) => (
            <a key={a.id} href={`/community/${a.post!.id}#a-${a.id}`} className="thread"><div><strong>{a.post!.title}</strong><small>{a.status === "flagged" ? "Held for review. " : ""}{a.body}</small></div></a>))}</div></>}
        </main>
      </div>
    </Shell>
  );
}
