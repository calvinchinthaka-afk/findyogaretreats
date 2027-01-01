"use server";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/auth";
import { searchRetreats } from "@/lib/retreats";
import { alertsReady } from "@/lib/search-alerts";
import { cleanSearch, filtersOf, KEYS, MOST_SEARCHES, searchHref } from "@/lib/saved-search.ts";

const ID = /^[0-9a-f-]{36}$/i;

/** "Email me when a new one matches." What is already there counts as seen. */
export async function watchSearch(f: FormData) {
  const query = cleanSearch(Object.fromEntries(KEYS.map((k) => [k, String(f.get(k) ?? "")])));
  if (!query) redirect("/search");
  const back = searchHref(query), v = await requireViewer(back), db = admin();
  if (!(await alertsReady())) redirect(back);
  const { count } = await db.from("saved_searches").select("id", { count: "exact", head: true }).eq("user_id", v.id);
  if ((count ?? 0) >= MOST_SEARCHES) redirect(`${back}&watch=full`);
  const seen = (await searchRetreats(filtersOf(query), 300)).map((r) => r.id);
  const { error } = await db.from("saved_searches").upsert({ user_id: v.id, query, seen }, { onConflict: "user_id,query", ignoreDuplicates: true });
  redirect(`${back}&watch=${error ? "error" : "on"}`);
}

/** From the wishlist page. */
export async function stopWatching(f: FormData) {
  const v = await requireViewer("/wishlist"), id = String(f.get("id") ?? "");
  if (ID.test(id)) await admin().from("saved_searches").delete().eq("id", id).eq("user_id", v.id);
  redirect("/wishlist?watch=off#searches");
}

/** From the link in an email. The ID is only ever sent to the person who saved the search. */
export async function stopFromEmail(f: FormData) {
  const id = String(f.get("search") ?? "");
  if (!ID.test(id)) redirect("/unsubscribe");
  const { error } = await admin().from("saved_searches").delete().eq("id", id);
  redirect(error ? `/unsubscribe?search=${id}&error=1` : "/unsubscribe?done=search");
}
