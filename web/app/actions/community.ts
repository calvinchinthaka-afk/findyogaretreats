"use server";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { getViewer, staffCan, moderatorEmails, type Viewer } from "@/lib/auth";
import { hostDid, staffDid } from "@/lib/record";
import { scanText } from "@/lib/scan.ts";
import { notify } from "@/lib/emails";
import { TOPICS } from "@/lib/community";

type HostViewer = Viewer & { host: NonNullable<Viewer["host"]> };
const clean = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);

/** Posts with contact details are held for a moderator instead of going live. */
export async function createPost(f: FormData) {
  const v = await getViewer();
  if (!v) redirect("/signin?next=/community/new");
  const title = clean(f, "title", 200), body = clean(f, "body", 5000), topic = clean(f, "topic", 40);
  const asked = clean(f, "retreat_id", 40), retreat = /^[0-9a-f-]{36}$/.test(asked) ? asked : null;
  if (title.length < 8 || !TOPICS[topic]) redirect(`/community/new?error=1${retreat ? `&retreat=${retreat}` : ""}`);
  const flagged = scanText(`${title}\n${body}`).length > 0;
  const { data } = await admin().from("community_posts").insert({ author_id: v.id, topic, retreat_id: retreat, title, body, status: flagged ? "flagged" : "live" }).select("id").single();
  if (flagged) await notify.moderators(await moderatorEmails("community"), "Community post held for review", "/moderate/community", "A post contained possible contact details and is waiting for review.");
  if (!data) redirect("/community/new?error=1");
  if (v.host) await hostDid(v as HostViewer, { entity: "community_post", id: data.id, action: "ask", label: title });
  redirect(`/community/${data.id}${flagged ? "?held=1" : ""}`);
}

export async function answer(f: FormData) {
  const postId = clean(f, "post_id", 40);
  const v = await getViewer();
  if (!v) redirect(`/signin?next=/community/${postId}`);
  const body = clean(f, "body", 5000);
  if (body.length < 3) redirect(`/community/${postId}?error=1`);
  const flagged = scanText(body).length > 0;
  const db = admin();
  const { data: post } = /^[0-9a-f-]{36}$/.test(postId) ? await db.from("community_posts").select("id, title, author_id, status, author:profiles!community_posts_author_id_fkey(email)").eq("id", postId).maybeSingle() : { data: null };
  if (!post || post.status !== "live") redirect("/community");
  const { error } = await db.from("community_answers").insert({ post_id: postId, author_id: v.id, body, status: flagged ? "flagged" : "live" });
  if (error) redirect(`/community/${postId}?error=1`);
  if (v.host) await hostDid(v as HostViewer, { entity: "community_answer", action: "answer", label: post.title as string, link: `/community/${postId}` });
  // Answers held for review are announced when a moderator publishes them.
  if (flagged) await notify.moderators(await moderatorEmails("community"), "Community answer held for review", "/moderate/community", "An answer contained possible contact details and is waiting for review.");
  else if (post.author_id !== v.id) await notify.newAnswer((post.author as unknown as { email: string }).email, post.title as string, postId);
  redirect(`/community/${postId}?${flagged ? "held" : "thanks"}=1#answers`);
}

export async function vote(f: FormData) {
  const postId = clean(f, "post_id", 40), answerId = clean(f, "answer_id", 40);
  const v = await getViewer();
  if (!v) redirect(`/signin?next=/community/${postId}`);
  const db = admin();
  const { data } = await db.from("votes").select("value").eq("user_id", v.id).eq("answer_id", answerId).maybeSingle();
  if (data) await db.from("votes").delete().eq("user_id", v.id).eq("answer_id", answerId);
  else await db.from("votes").insert({ user_id: v.id, answer_id: answerId, value: 1 });
  redirect(`/community/${postId}#a-${answerId}`);
}

export async function accept(f: FormData) {
  const postId = clean(f, "post_id", 40), answerId = clean(f, "answer_id", 40);
  const v = await getViewer();
  const db = admin();
  const { data: p } = await db.from("community_posts").select("author_id, title").eq("id", postId).single();
  if (!v || (p?.author_id !== v.id && !staffCan(v, "community"))) redirect(`/community/${postId}`);
  await db.from("community_posts").update({ accepted_answer_id: answerId }).eq("id", postId);
  if (p!.author_id !== v.id) await staffDid(v, { entity: "community_post", id: postId, action: "accept", label: p!.title });
  redirect(`/community/${postId}#a-${answerId}`);
}

export async function report(f: FormData) {
  const postId = clean(f, "post_id", 40), answerId = clean(f, "answer_id", 40);
  const v = await getViewer();
  if (!v) redirect(`/signin?next=/community/${postId}`);
  await admin().from("moderation_log").insert({ entity: answerId ? "community_answer" : "community_post", entity_id: answerId || postId, moderator_id: null, action: "reported", note: `Reported by ${v.id}` });
  await notify.moderators(await moderatorEmails("community"), "Community report", "/moderate/community", "Someone reported a community post or answer.");
  redirect(`/community/${postId}?reported=1`);
}
