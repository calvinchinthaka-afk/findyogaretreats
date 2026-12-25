import { ModShell } from "@/components/ModShell";
import { requireModerator } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { moderateCommunity } from "@/app/actions/moderate";
import { scanText } from "@/lib/scan.ts";

export const metadata = { title: "Community moderation | FindYogaRetreats", robots: { index: false } };

export default async function ModCommunity({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const sp = await searchParams;
  const db = admin();
  const [{ data: posts }, { data: answers }, { data: reports }] = await Promise.all([
    db.from("community_posts").select("id, title, body, created_at, author:profiles!community_posts_author_id_fkey(first_name, email)").eq("status", "flagged").order("created_at"),
    db.from("community_answers").select("id, body, post_id, created_at, author:profiles!community_answers_author_id_fkey(first_name, email)").eq("status", "flagged").order("created_at"),
    db.from("moderation_log").select("entity, entity_id, created_at").eq("action", "reported").order("created_at", { ascending: false }).limit(30),
  ]);
  type Item = { kind: "post" | "answer"; id: string; text: string; link: string; who: string; when: string };
  const items: Item[] = [
    ...((posts ?? []) as unknown as { id: string; title: string; body: string; created_at: string; author: { first_name: string | null; email: string } }[]).map((x) => ({ kind: "post" as const, id: x.id, text: `${x.title}\n\n${x.body}`, link: `/community/${x.id}`, who: x.author.first_name ?? x.author.email, when: x.created_at })),
    ...((answers ?? []) as unknown as { id: string; body: string; post_id: string; created_at: string; author: { first_name: string | null; email: string } }[]).map((x) => ({ kind: "answer" as const, id: x.id, text: x.body, link: `/community/${x.post_id}#a-${x.id}`, who: x.author.first_name ?? x.author.email, when: x.created_at })),
  ];
  return (
    <ModShell viewer={v} current="/moderate/community">
      <div className="dash-top"><h1>Community</h1></div>
      {sp.done && <p className="notice">Done.</p>}
      <h2>Held for review</h2>
      {items.length ? items.map((x) => (
        <div key={x.id} className="panel stack" style={{ marginBottom: 12 }}>
          <div className="row between"><b>{x.kind} by {x.who}</b><a className="btn btn-outline btn-sm" href={x.link}>Open</a></div>
          <p style={{ whiteSpace: "pre-line", margin: 0 }}>{x.text}</p>
          <p className="small muted" style={{ margin: 0 }}>Flags: {scanText(x.text).map((f) => `${f.kind} “${f.match}”`).join(", ") || "none"}</p>
          <form action={moderateCommunity} className="row"><input type="hidden" name="id" value={x.id} /><input type="hidden" name="kind" value={x.kind} />
            <button className="btn btn-dark btn-sm" name="status" value="live">Publish</button><button className="btn btn-outline btn-sm" name="status" value="removed">Remove</button></form>
        </div>
      )) : <p className="muted">Nothing held.</p>}
      <h2 className="mt-3">Recent reports</h2>
      <ul className="timeline">{(reports ?? []).map((r, i) => <li key={i}><span>{r.entity.replace("community_", "")} {r.entity_id.slice(0, 8)}</span><span className="muted">{new Date(r.created_at).toLocaleString("en-GB")}</span></li>)}</ul>
    </ModShell>
  );
}
