import "server-only";
import { cache } from "react";
import { admin } from "./supabase/server";
import { staffCan, type Viewer } from "./auth";
import { flaggedMessages } from "./flagged-data";
import { REPORT_TOPIC } from "./report.ts";
import { changesWaiting } from "./change-data";
import { picturesWaiting } from "./picture-data";
import type { Area } from "./staff.ts";

/** Unread messages, by conversation. The filter names the join by its alias, "thread": by table name it would be ignored. */
export const unreadThreads = cache(async (v: Viewer): Promise<Map<string, number>> => {
  const out = new Map<string, number>();
  const mine = [`guest_id.eq.${v.id}`, ...(v.host ? [`host_id.eq.${v.host.id}`] : [])];
  const { data } = await admin().from("messages").select("thread_id, thread:threads!inner(id)").or(mine.join(","), { referencedTable: "thread" }).is("read_at", null).eq("blocked_content", false).neq("sender_id", v.id).limit(500);
  for (const m of data ?? []) out.set(m.thread_id as string, (out.get(m.thread_id as string) ?? 0) + 1);
  return out;
});

/** New public answers to this person's questions since they last looked. */
const newAnswers = async (v: Viewer) => {
  const { count } = await admin().from("community_answers").select("id, post:community_posts!community_answers_post_id_fkey!inner(author_id)", { count: "exact", head: true })
    .eq("post.author_id", v.id).eq("status", "live").neq("author_id", v.id).gt("created_at", v.profile.answers_seen_at ?? "1970-01-01");
  return count ?? 0;
};

/** The numbers shown next to menu items: things waiting for this person. */
export const navCounts = cache(async (v: Viewer, area: "account" | "host" | "moderate"): Promise<Record<string, number>> => {
  const db = admin();
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const head = { count: "exact", head: true } as const;
  if (area === "moderate") {
    const n = (area: Area, q: () => PromiseLike<{ count: number | null }>) => (staffCan(v, area) ? count(q()) : 0);
    const [versions, checks, pictures, changes, posts, answers, merch, contact, reports, flagged] = await Promise.all([
      n("retreats", () => db.from("retreat_versions").select("id, retreat:retreats!retreat_versions_retreat_id_fkey!inner(status)", head).eq("status", "in_review").neq("retreat.status", "archived")),
      n("hosts", () => db.from("verifications").select("id", head).in("status", ["pending", "requested"]).not("type", "in", "(id,bank)")),
      staffCan(v, "hosts") ? picturesWaiting() : 0, staffCan(v, "hosts") ? changesWaiting() : 0,
      n("community", () => db.from("community_posts").select("id", head).eq("status", "flagged")), n("community", () => db.from("community_answers").select("id", head).eq("status", "flagged")),
      n("magazine", () => db.from("merch_designs").select("id", head).eq("status", "approved")), n("messages", () => db.from("contact_messages").select("id", head).eq("status", "new").neq("topic", REPORT_TOPIC)),
      n("messages", () => db.from("contact_messages").select("id", head).eq("status", "new").eq("topic", REPORT_TOPIC)), staffCan(v, "messages") ? flaggedMessages().then((x) => x.length) : 0,
    ]);
    return { "/moderate": versions, "/moderate/hosts": checks, "/moderate/pictures": pictures, "/moderate/changes": changes, "/moderate/community": posts + answers, "/moderate/merch": merch, "/moderate/contact": contact, "/moderate/reports": reports, "/moderate/flagged": flagged };
  }
  const messages = unreadThreads(v).then((m) => [...m.values()].reduce((a, b) => a + b, 0));
  if (area === "host") {
    const [m, invites] = await Promise.all([messages, count(db.from("retreat_teachers").select("retreat_id, teacher:teachers!inner(user_id)", head).eq("teacher.user_id", v.id).eq("status", "invited"))]);
    return { "/messages": m, "/host/teachers": invites };
  }
  const [m, answers] = await Promise.all([messages, newAnswers(v)]);
  return { "/messages": m, "/account/questions": answers };
});
