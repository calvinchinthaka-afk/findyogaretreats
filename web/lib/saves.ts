import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { admin } from "./supabase/server";
import { isConfigured } from "./env";
import { getViewer } from "./auth";
import { changeSaved, readSaved, writeSaved, SAVED_COOKIE, SAVED_DAYS, SAVE_KINDS, type SavedItem, type SaveKind } from "./saved-cookie.ts";

export type { SaveKind } from "./saved-cookie.ts";
const TABLE: Record<SaveKind, [string, string]> = { retreat: ["wishlist_items", "retreat_id"], teacher: ["saved_teachers", "teacher_id"], article: ["saved_articles", "article_id"] };

/** Everything this visitor has saved, newest first. Signed-out visitors keep theirs in a cookie. Remembered for the request. */
export const savedItems = cache(async (): Promise<Record<SaveKind, string[]>> => {
  const out: Record<SaveKind, string[]> = { retreat: [], teacher: [], article: [] };
  if (!isConfigured.supabase()) return out;
  const [v, jar] = await Promise.all([getViewer(), cookies()]);
  for (const x of readSaved(jar.get(SAVED_COOKIE)?.value).reverse()) out[x.kind].push(x.id);
  if (v) await Promise.all(SAVE_KINDS.map(async (k) => {
    const [table, col] = TABLE[k];
    const { data } = await admin().from(table).select(col).eq("user_id", v.id).order("created_at", { ascending: false }).limit(500);
    out[k] = [...new Set([...out[k], ...((data ?? []) as unknown as Record<string, string>[]).map((r) => r[col])])];
  }));
  return out;
});
export const isSaved = async (kind: SaveKind, id: string) => (await savedItems())[kind].includes(id);
export const savedCount = async () => { const s = await savedItems(); return s.retreat.length + s.teacher.length + s.article.length; };

const cookieOptions = { maxAge: SAVED_DAYS * 86400, httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

/** Save or remove one thing. Returns whether it worked. Only for route handlers and server actions. */
export async function setSaved(item: SavedItem, on: boolean): Promise<boolean> {
  const v = await getViewer();
  if (!v) {
    const jar = await cookies();
    const next = changeSaved(readSaved(jar.get(SAVED_COOKIE)?.value), item, on);
    if (next.length) jar.set(SAVED_COOKIE, writeSaved(next), cookieOptions); else jar.delete(SAVED_COOKIE);
    return true;
  }
  await mergeSaved(v.id);
  return change(v.id, item, on);
}

async function change(userId: string, item: SavedItem, on: boolean): Promise<boolean> {
  const [table, col] = TABLE[item.kind], db = admin();
  const { error } = on
    ? await db.from(table).upsert({ user_id: userId, [col]: item.id }, { onConflict: `user_id,${col}`, ignoreDuplicates: true })
    : await db.from(table).delete().eq("user_id", userId).eq(col, item.id);
  return !error;
}

/** After signing in: move what was saved on this device into the account, then clear the cookie. */
export async function mergeSaved(userId: string): Promise<void> {
  const jar = await cookies();
  const items = readSaved(jar.get(SAVED_COOKIE)?.value);
  if (!items.length) return;
  // One at a time, so a retreat that has since been removed doesn't stop the others.
  await Promise.all(items.map((x) => change(userId, x, true)));
  jar.delete(SAVED_COOKIE);
}
