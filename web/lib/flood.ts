import "server-only";
import { admin } from "./supabase/server";
import { LIMITS, since, type Limit } from "./limits.ts";

const WHERE: Record<Limit, [table: string, who: string]> = {
  post: ["community_posts", "author_id"], answer: ["community_answers", "author_id"], message: ["messages", "sender_id"],
  conversation: ["threads", "guest_id"], advert: ["magazine_ads", "contact_email"],
};

/** Has this person already sent as many as anyone needs to? Counted in the database, so it holds across servers. */
export async function tooMany(kind: Limit, who: string): Promise<boolean> {
  const [table, col] = WHERE[kind];
  const { count, error } = await admin().from(table).select("id", { count: "exact", head: true }).eq(col, who).gte("created_at", since(kind));
  if (error) console.error("[limits]", kind, error.message);
  return (count ?? 0) >= LIMITS[kind][0];
}
