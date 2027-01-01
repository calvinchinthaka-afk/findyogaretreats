import type { Metadata } from "next";
import { JsonLd, SITE, breadcrumb, webPage, itemList } from "@/components/JsonLd";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ReportLink } from "@/components/ReportLink";
import { heldBecause } from "@/lib/held.ts";
import { Shell } from "@/components/Shell";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
import { getViewer, staffCan } from "@/lib/auth";
import { answer, vote, accept, report } from "@/app/actions/community";
import { TOPICS } from "@/lib/community";
import { ShareButton } from "@/components/ShareButton";
import { describe, withBrand } from "@/lib/seo.ts";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };
type Post = { id: string; title: string; body: string; topic: string; status: string; author_id: string; accepted_answer_id: string | null; created_at: string; retreat: { slug: string; title: string; host_id: string } | null };

const load = cache(async (id: string) => {
  if (!isConfigured.supabase()) return null;
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data } = await admin().from("community_posts").select("*, retreat:retreats(slug, title, host_id)").eq("id", id).maybeSingle<Post>();
  return data;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).id);
  return p?.status === "live" ? { title: withBrand(p.title), description: describe([p.body || p.title, "Read answers from guests, hosts and teachers, or add your own"]), alternates: { canonical: `/community/${p.id}` } } : {};
}

/** Each answered question is its own indexable page (QAPage structured data). */
export default async function PostPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const [p, v] = await Promise.all([load(id), getViewer()]);
  if (!p) notFound();
  if (p.status !== "live" && p.author_id !== v?.id && !staffCan(v, "community")) notFound();
  const db = admin();
  const { data: answers } = await db.from("community_answers").select("id, body, created_at, author_id, status, author:profiles!community_answers_author_id_fkey(first_name), votes(value, user_id)").eq("post_id", id).order("created_at");
  const authorIds = [p.author_id, ...(answers ?? []).map((a) => a.author_id as string)];
  const [{ data: hosts }, { data: verified }, { data: asker }] = await Promise.all([
    db.from("hosts").select("user_id, name, slug, verification_status").in("user_id", authorIds),
    db.from("bookings").select("guest_id").in("guest_id", authorIds).eq("status", "completed"),
    db.from("profiles").select("first_name").eq("id", p.author_id).single(),
  ]);
  const hostOf = new Map((hosts ?? []).map((h) => [h.user_id as string, h]));
  const verifiedGuests = new Set((verified ?? []).map((b) => b.guest_id as string));
  const badge = (uid: string) => hostOf.has(uid) ? (hostOf.get(uid)!.verification_status === "verified" ? <a className="badge dark" href={`/hosts/${hostOf.get(uid)!.slug}`}>Host · {hostOf.get(uid)!.name}</a> : <span className="badge dark">Host</span>) : verifiedGuests.has(uid) ? <span className="badge green">Verified guest</span> : null;
  const list = ((answers ?? []) as unknown as { id: string; body: string; created_at: string; author_id: string; status: string; author: { first_name: string | null } | null; votes: { value: number; user_id: string }[] }[])
    .filter((a) => a.status === "live" || a.author_id === v?.id || staffCan(v, "community"))
    .map((a) => ({ ...a, score: a.votes.reduce((s, x) => s + x.value, 0), mine: a.votes.some((x) => x.user_id === v?.id) }))
    .sort((a, b) => Number(b.id === p.accepted_answer_id) - Number(a.id === p.accepted_answer_id) || b.score - a.score);
  const waits = heldBecause("", v?.host, staffCan(v, "community"));
  const canAccept = v && (v.id === p.author_id || staffCan(v, "community"));
  const jsonLd = list.length ? {
    "@type": "QAPage", "@id": `${SITE}/community/${p.id}#webpage`, url: `${SITE}/community/${p.id}`, isPartOf: { "@id": `${SITE}/#website` }, breadcrumb: { "@id": `${SITE}/community/${p.id}#breadcrumb` }, mainEntity: { "@type": "Question", name: p.title, text: p.body || p.title, answerCount: list.length, dateCreated: p.created_at,
      ...(list.some((a) => a.id === p.accepted_answer_id) ? { acceptedAnswer: { "@type": "Answer", text: list.find((a) => a.id === p.accepted_answer_id)?.body, url: `${SITE}/community/${p.id}#a-${p.accepted_answer_id}` } } : {}),
      suggestedAnswer: list.filter((a) => a.id !== p.accepted_answer_id).slice(0, 5).map((a) => ({ "@type": "Answer", text: a.body, upvoteCount: a.score })) },
  } : null;
  return (
    <Shell nav="community">
      <JsonLd data={[breadcrumb(`/community/${p.id}`, [["Community", "/community"], [TOPICS[p.topic], `/community?topic=${p.topic}`], [p.title, `/community/${p.id}`]]),
        ...(jsonLd ? [jsonLd] : [webPage(`/community/${p.id}`, { name: p.title })])]} />
      <main className="wrap app-page" style={{ maxWidth: 820 }}>
        <a className="link-arrow" href={`/community?topic=${p.topic}`}>← All {TOPICS[p.topic].toLowerCase()} questions</a>
        {sp.held && <p className="notice warn mt-1" role="status">{sp.held === "host" ? "Thank you. A moderator reads posts from hosts before they go live, so only you can see this one for now." : sp.held === "example" ? "Example accounts are shared, so a moderator reads what they post first." : "Your post looks like it contains contact details, so a moderator will check it before it’s public."}</p>}
        {sp.thanks && <p className="notice mt-1" role="status">Thank you. Your answer is live{v && p.author_id !== v.id ? ", and we’ve told the person who asked" : ""}.</p>}
        {sp.reported && <p className="notice mt-1">Thanks, our team will take a look.</p>}
        <h1 className="mt-1">{p.title}</h1>
        <div className="status-line">Asked by {asker?.first_name ?? "a guest"} {badge(p.author_id)} · {new Date(p.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}{p.retreat && <> · about <a href={`/retreats/${p.retreat.slug}`}>{p.retreat.title}</a></>}</div>
        {p.body && <p style={{ whiteSpace: "pre-line" }} className="mt-1">{p.body}</p>}
        {p.status === "live" && <div className="mt-1"><ShareButton url={`/community/${p.id}`} title={p.title} label="Share this question" icon /></div>}
        <h2 className="mt-3" id="answers">{list.length} answer{list.length === 1 ? "" : "s"}</h2>
        {list.map((a) => (
          <div key={a.id} id={`a-${a.id}`} className={`panel answer${a.id === p.accepted_answer_id ? " accepted" : ""}`}>
            <div className="row between"><div className="status-line"><b>{a.author?.first_name ?? "Member"}</b>{badge(a.author_id)}{a.id === p.accepted_answer_id && <span className="badge green">✓ Accepted answer</span>}{a.status !== "live" && <span className="badge amber">Held for review</span>}</div>
              <span className="small muted">{new Date(a.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</span></div>
            <p style={{ whiteSpace: "pre-line" }}>{a.body}</p>
            <div className="row">
              <form action={vote}><input type="hidden" name="post_id" value={p.id} /><input type="hidden" name="answer_id" value={a.id} /><button className={`btn btn-sm ${a.mine ? "btn-dark" : "btn-outline"}`}>▲ Helpful · {a.score}</button></form>
              {canAccept && a.id !== p.accepted_answer_id && <form action={accept}><input type="hidden" name="post_id" value={p.id} /><input type="hidden" name="answer_id" value={a.id} /><button className="btn btn-outline btn-sm">Accept answer</button></form>}
              {v ? <form action={report}><input type="hidden" name="post_id" value={p.id} /><input type="hidden" name="answer_id" value={a.id} /><button className="link-btn small">Report</button></form> : <a className="link-btn small" href={`/report?page=/community/${p.id}`} rel="nofollow">Report</a>}
            </div>
          </div>
        ))}
        {v ? (
          <form action={answer} className="panel stack mt-2">
            <input type="hidden" name="post_id" value={p.id} />
            {sp.error && <p className="notice error">{sp.error === "busy" ? "You’ve written a lot of answers in the last hour. Please wait a little before you write another." : "Please write an answer."}</p>}
            <div className="fld"><label htmlFor="ans">Your answer</label><textarea id="ans" name="body" required /></div>
            <p className="small muted" style={{ margin: 0 }}>No contact details or links to other booking sites.{waits ? " A moderator reads posts from hosts before they go live." : ""}</p>
            <button className="btn btn-dark" type="submit" style={{ justifySelf: "start" }}>Post answer</button>
          </form>
        ) : <p className="mt-2"><a className="btn btn-outline" href={`/signin?next=/community/${p.id}`}>Sign in to answer</a></p>}
        {v ? <form action={report} className="mt-2"><input type="hidden" name="post_id" value={p.id} /><button className="link-btn small">Report this question</button></form> : <ReportLink page={`/community/${p.id}`} what="question" />}
      </main>
    </Shell>
  );
}
