import "server-only";
import { admin } from "./supabase/server";
import { searchRetreats, type RetreatWithParts } from "./retreats";
import { allTeachers, type TeacherCardData } from "./teachers";
import type { SaveKind } from "./saves";

export type SavedArticle = { id: string; slug: string; title: string; excerpt: string | null; cover_url: string | null; kind: string };
export type SavedThings = { retreats: RetreatWithParts[]; teachers: TeacherCardData[]; articles: SavedArticle[]; gone: { id: string; title: string }[] };

/** The saved things that guests can still see, in the order they were saved, plus the names of retreats that aren't on the site now. */
export async function loadSaved(ids: Record<SaveKind, string[]>): Promise<SavedThings> {
  const db = admin();
  const [retreats, everyone, { data: articles }] = await Promise.all([
    ids.retreat.length ? searchRetreats({ ids: ids.retreat }, 300) : [],
    ids.teacher.length ? allTeachers() : [],
    ids.article.length ? db.from("articles").select("id, slug, title, excerpt, cover_url, kind").in("id", ids.article).eq("status", "published") : { data: [] },
  ]);
  const inOrder = <T extends { id: string }>(list: T[], order: string[]) => order.flatMap((id) => list.find((x) => x.id === id) ?? []);
  const missing = ids.retreat.filter((id) => !retreats.some((r) => r.id === id));
  // Only retreats that were once public have a name to show.
  const { data: gone } = missing.length ? await db.from("retreats").select("id, title").in("id", missing).not("published_at", "is", null) : { data: [] };
  return { retreats: inOrder(retreats, ids.retreat), teachers: inOrder(everyone, ids.teacher), articles: inOrder((articles ?? []) as SavedArticle[], ids.article), gone: (gone ?? []) as { id: string; title: string }[] };
}
