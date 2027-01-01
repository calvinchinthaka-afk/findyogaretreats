import "server-only";
import { cache } from "react";
import { admin } from "./supabase/server";
import { env, isConfigured } from "./env";
import { isDemoEmail } from "./demo.ts";
import { esc, money, today } from "./format";
import { button, p, sendEmail } from "./email";
import { fromPrice, LENGTHS, LEVELS, searchRetreats, TYPE_LABEL, type RetreatWithParts } from "./retreats";
import { describeSearch, filtersOf, freshMatches, isOver, searchHref, type SavedQuery } from "./saved-search.ts";

export interface SavedSearch { id: string; user_id: string; query: SavedQuery; seen: string[] }
export const inWords = (s: SavedQuery) => describeSearch(s, { type: TYPE_LABEL, level: LEVELS, length: LENGTHS });

/** False until the database update for saved searches has been made, so the button never shows before it works. */
let ready = false;
export const alertsReady = cache(async (): Promise<boolean> => {
  if (ready || !isConfigured.supabase()) return ready;
  const { error } = await admin().from("saved_searches").select("id").limit(1);
  return (ready = !error);
});

export async function mySearches(userId: string): Promise<SavedSearch[]> {
  if (!(await alertsReady())) return [];
  const { data } = await admin().from("saved_searches").select("id, user_id, query, seen").eq("user_id", userId).order("created_at", { ascending: false });
  return (data ?? []) as SavedSearch[];
}

/** Hourly job. Each search is looked at once a day, and each person gets one email however many searches matched. */
export async function sendSearchAlerts(): Promise<number> {
  if (!(await alertsReady())) return 0;
  const db = admin(), on = today();
  const { data, error } = await db.from("saved_searches").select("id, user_id, query, seen, person:profiles(email)").lt("checked_at", new Date(Date.now() - 23 * 3600_000).toISOString()).order("checked_at").limit(200);
  if (error) throw new Error(error.message);
  const people = new Map<string, { to: string; rows: SavedSearch[] }>();
  for (const r of (data ?? []) as unknown as (SavedSearch & { person: { email: string } | null })[]) {
    const e = people.get(r.user_id) ?? { to: r.person?.email ?? "", rows: [] };
    e.rows.push(r); people.set(r.user_id, e);
  }
  let sent = 0;
  for (const { to, rows } of people.values()) {
    const over = rows.filter((r) => isOver(r.query, on)), live = rows.filter((r) => !isOver(r.query, on));
    if (over.length) await db.from("saved_searches").delete().in("id", over.map((r) => r.id));
    const found = await Promise.all(live.map(async (row) => ({ row, fresh: freshMatches(await searchRetreats(filtersOf(row.query), 300), row.seen) })));
    // The note of what they've been sent is saved first. If that fails, no email goes, so nobody gets the same one every hour.
    const keep = (row: SavedSearch, seen: string[], checked_at: string) => db.from("saved_searches").update({ checked_at, seen: seen.slice(-500) }).eq("id", row.id);
    const saved = await Promise.all(found.map(async ({ row, fresh }) => { const { error: e } = await keep(row, [...row.seen, ...fresh.map((r) => r.id)], new Date().toISOString()); if (e) console.error("[search alerts]", e.message); return !e; }));
    const news = found.filter((f, i) => saved[i] && f.fresh.length);
    if (!news.length || !to || isDemoEmail(to)) continue;
    if (await sendEmail(to, news.length === 1 && news[0].fresh.length === 1 ? "A new retreat matches your search" : "New retreats match your search", letter(news))) sent++;
    else await Promise.all(news.map(({ row }) => keep(row, row.seen, new Date(0).toISOString()))); // tried again next hour
  }
  return sent;
}

const link = (path: string, text: string) => `<a href="${env.siteUrl}${esc(path)}" style="color:#33383c">${esc(text)}</a>`;
function letter(news: { row: SavedSearch; fresh: RetreatWithParts[] }[]): string {
  return news.map(({ row, fresh }) => p(`<b>${esc(inWords(row.query))}</b>`) + fresh.slice(0, 5).map((r) => {
    const from = fromPrice(r);
    return p(`${link(`/retreats/${r.slug}`, r.title)}<br>${esc([[r.location, r.country].filter(Boolean).join(", "), `${r.days} days`, from ? `from ${money(from)} per person` : ""].filter(Boolean).join(" · "))}`);
  }).join("") + (fresh.length > 5 ? p(`And ${fresh.length - 5} more.`) : "") + button(`${env.siteUrl}${searchHref(row.query)}`, "See this search") +
    p(`<small>You asked us to watch this search. ${link(`/unsubscribe?search=${row.id}`, "Stop these emails")}</small>`)).join("");
}
