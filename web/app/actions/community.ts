"use server";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { getViewer, staffCan, moderatorEmails, type Viewer } from "@/lib/auth";
import { hostDid, staffDid } from "@/lib/record";
import { heldBecause } from "@/lib/held.ts";
import { notify } from "@/lib/emails";
import { TOPICS } from "@/lib/community";
import { tooMany } from "@/lib/flood";
import { isDemoEmail } from "@/lib/demo.ts";
import { env } from "@/lib/env";

type HostViewer = Viewer & { host: NonNullable<Viewer["host"]> };
const UUID = /^[0-9a-f-]{36}$/;
/** On the live site, anyone can sign in to an example account, so nothing it writes goes straight up. */
const shared = (v: Viewer) => isDemoEmail(v.email) && !env.demoStaff;
const clean = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);

const WHY = { example: "It was written from a shared example account.", contact: "It may contain contact details.", host: "It was written by a host, and hosts’ posts are checked before they go live." };

/** Posts by hosts, and any with contact details, are held for a moderator instead of going live. */
export async function createPost(f: FormData) {
  const v = await getViewer();
  if (!v) redirect("/signin?next=/community/new");
  const title = clean(f, "title", 200), body = clean(f, "body", 5000), topic = clean(f, "topic", 40);
  const asked = clean(f, "retreat_id", 40), retreat = /^[0-9a-f-]{36}$/.test(asked) ? asked : null;
  if (title.length < 8 || !TOPICS[topic]) redirect(`/community/new?error=1${retreat ? `&retreat=${retreat}` : ""}`);
  if (await tooMany("post", v.id)) redirect("/community/new?error=busy");
  const flagged = heldBecause(`${title}\n${body}`, v.host, staffCan(v, "community"), shared(v));
  const { data } = await admin().from("community_posts").insert({ author_id: v.id, topic, retreat_id: retreat, title, body, status: flagged ? "flagged" : "live" }).select("id").single();
  if (flagged) await notify.moderators(await moderatorEmails("community"), "Community post held for review", "/moderate/community", `A question is waiting for you. ${WHY[flagged]}`);
  if (!data) redirect("/community/new?error=1");
  if (v.host) await hostDid(v as HostViewer, { entity: "community_post", id: data.id, action: "ask", label: title });
  redirect(`/community/${data.id}${flagged ? `?held=${flagged}` : ""}`);
}

export async function answer(f: FormData) {
  const postId = clean(f, "post_id", 40);
  const v = await getViewer();
  if (!v) redirect(`/signin?next=/community/${postId}`);
  const body = clean(f, "body", 5000);
  if (body.length < 3) redirect(`/community/${postId}?error=1`);
  if (await tooMany("answer", v.id)) redirect(`/community/${postId}?error=busy#answers`);
  const flagged = heldBecause(body, v.host, staffCan(v, "community"), shared(v));
  const db = admin();
  const { data: post } = /^[0-9a-f-]{36}$/.test(postId) ? await db.from("community_posts").select("id, title, author_id, status, author:profiles!community_posts_author_id_fkey(email)").eq("id", postId).maybeSingle() : { data: null };
  if (!post || post.status !== "live") redirect("/community");
  const { error } = await db.from("community_answers").insert({ post_id: postId, author_id: v.id, body, status: flagged ? "flagged" : "live" });
  if (error) redirect(`/community/${postId}?error=1`);
  if (v.host) await hostDid(v as HostViewer, { entity: "community_answer", action: "answer", label: post.title as string, link: `/community/${postId}` });
  // Answers held for review are announced when a moderator publishes them.
  if (flagged) await notify.moderators(await moderatorEmails("community"), "Community answer held for review", "/moderate/community", `An answer is waiting for you. ${WHY[flagged]}`);
  else if (post.author_id !== v.id) await notify.newAnswer((post.author as unknown as { email: string }).email, post.title as string, postId);
  redirect(`/community/${postId}?${flagged ? `held=${flagged}` : "thanks=1"}#answers`);
}

export async function vote(f: FormData) {
  const postId = clean(f, "post_id", 40), answerId = clean(f, "answer_id", 40);
  const v = await getViewer();
  if (!v) redirect(`/signin?next=/community/${postId}`);
  const db = admin();
  // A thank-you is for someone else's answer that everyone can see.
  const { data: a } = UUID.test(answerId) ? await db.from("community_answers").select("post_id, author_id, status").eq("id", answerId).maybeSingle() : { data: null };
  if (!a || a.post_id !== postId || a.status !== "live" || a.author_id === v.id) redirect(UUID.test(postId) ? `/community/${postId}#answers` : "/community");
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
  const { data: a } = UUID.test(answerId) ? await db.from("community_answers").select("id").eq("id", answerId).eq("post_id", postId).eq("status", "live").maybeSingle() : { data: null };
  if (!a) redirect(`/community/${postId}`);
  await db.from("community_posts").update({ accepted_answer_id: answerId }).eq("id", postId);
  if (p!.author_id !== v.id) await staffDid(v, { entity: "community_post", id: postId, action: "accept", label: p!.title });
  redirect(`/community/${postId}#a-${answerId}`);
}

export async function report(f: FormData) {
  const postId = clean(f, "post_id", 40), answerId = clean(f, "answer_id", 40);
  const v = await getViewer();
  if (!v) redirect(`/signin?next=/community/${postId}`);
  if (!UUID.test(postId) || (answerId && !UUID.test(answerId))) redirect("/community");
  // The same person reporting the same thing again that day changes nothing, and one person can only send so many.
  const mine = () => admin().from("moderation_log").select("id", { count: "exact", head: true }).eq("action", "reported").eq("note", `Reported by ${v.id}`).gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
  const [{ count: again }, { count: all }] = await Promise.all([mine().eq("entity_id", answerId || postId), mine()]);
  if (again || (all ?? 0) >= 20) redirect(`/community/${postId}?reported=1`);
  await admin().from("moderation_log").insert({ entity: answerId ? "community_answer" : "community_post", entity_id: answerId || postId, moderator_id: null, action: "reported", note: `Reported by ${v.id}` });
  await notify.moderators(await moderatorEmails("community"), "Community report", "/moderate/community", "Someone reported a community post or answer.");
  redirect(`/community/${postId}?reported=1`);
}
