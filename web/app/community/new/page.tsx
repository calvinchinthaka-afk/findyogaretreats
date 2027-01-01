import { Shell } from "@/components/Shell";
import { requireViewer, staffCan } from "@/lib/auth";
import { heldBecause } from "@/lib/held.ts";
import { createPost } from "@/app/actions/community";
import { TOPICS } from "@/lib/community";

export const metadata = { title: "Ask a question | FindYogaRetreats", robots: { index: false } };

export default async function NewPost({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const v = await requireViewer(`/community/new${sp.retreat ? `?retreat=${encodeURIComponent(sp.retreat)}` : sp.topic ? `?topic=${encodeURIComponent(sp.topic)}` : ""}`);
  return (
    <Shell nav="community">
      <main className="wrap app-page" style={{ maxWidth: 720 }}>
        <h1>Ask the community</h1>
        {sp.error && <p className="notice error">{sp.error === "busy" ? "You’ve asked a lot of questions in the last hour. Please wait a little before you ask another." : "Please write a question of at least 8 characters and choose a topic."}</p>}
        <form action={createPost} className="panel stack">
          {sp.retreat && <input type="hidden" name="retreat_id" value={sp.retreat} />}
          {sp.retreat && <p className="notice">This question will show on the retreat page and the host can answer publicly.</p>}
          <div className="fld"><label htmlFor="t">Your question</label><input id="t" name="title" required minLength={8} maxLength={200} placeholder="Is Bali OK for a first solo retreat in March?" /></div>
          <div className="fld"><label htmlFor="tp">Topic</label><select id="tp" name="topic" defaultValue={sp.topic && Object.hasOwn(TOPICS, sp.topic) ? sp.topic : "first_retreat"}>{Object.entries(TOPICS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="fld"><label htmlFor="b">More detail (optional)</label><textarea id="b" name="body" /></div>
          <p className="small muted" style={{ margin: 0 }}>Please don’t share phone numbers, emails or social handles. Posts that do are held for review.{heldBecause("", v.host, staffCan(v, "community")) ? " A moderator reads posts from hosts before they go live." : ""}</p>
          <button className="btn btn-primary" type="submit">Post question</button>
        </form>
      </main>
    </Shell>
  );
}
