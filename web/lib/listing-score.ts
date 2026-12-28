import type { RetreatContent } from "./types";

export type ScoreItem = { key: string; label: string; why: string; href: string; points: number; done: boolean };

/** How complete a listing is, out of 100, with what to do next. Shown to hosts and moderators. */
export function listingScore(c: Partial<RetreatContent>, extra: { rooms?: { photos?: string[] | null }[]; upcomingDates?: number } = {}): { score: number; items: ScoreItem[] } {
  const d = c.details ?? {};
  const len = (s?: string | null) => (s ?? "").trim().length;
  const row = (key: string, points: number, done: boolean, label: string, why: string, href: string): ScoreItem => ({ key, points, done, label, why, href });
  const items = [
    row("photos", 15, (c.images?.length ?? 0) >= 5, "Add at least 5 real photos", "The shala, a bedroom, the food, the grounds and a class.", "#photos-images"),
    row("description", 12, len(c.description) >= 400, "Write a fuller description", "At least 400 characters: a typical day, who it suits and what makes it yours.", "#description"),
    row("title", 10, len(c.title) >= 15 && len(c.title) <= 80, "Write a clear title", "Length, theme and place, in 15 to 80 characters.", "#title"),
    row("programme", 10, !!(d.program?.length || len(d.program_intro) >= 80), "Describe the programme", "Guests want to know what each day looks like.", "#program_intro"),
    row("summary", 8, len(c.summary) >= 60, "Add a one-line summary", "At least 60 characters. It’s what Google shows.", "#summary"),
    row("included", 7, (c.inclusions?.length ?? 0) >= 4, "List what’s included", "At least 4 things. The first three show in search.", "#inclusions"),
    row("rooms", 7, !!extra.rooms?.some((r) => r.photos?.length), "Add rooms with photos", "People choose the bed before the retreat.", "#step-rooms"),
    row("food", 6, !!(len(d.food_about) >= 40 && d.meals?.length), "Describe the food", "Say which meals and diets you cater for.", "#food_about"),
    row("dates", 5, (extra.upcomingDates ?? 0) > 0, "Add upcoming dates", "Nobody can book without one.", "#dates"),
    row("team", 5, !!d.team?.length, "Introduce your team", "Name, role and a few lines about each person.", "#team-editor"),
    row("travel", 5, !!(d.airports?.length || len(d.transfers)), "Explain how to get there", "Nearest airport, journey time and transfer price.", "#transfers"),
    row("place", 5, !!(c.location && c.country), "Add the town and country", "So guests can find you in search.", "#location"),
    row("styles", 5, !!(c.styles?.length && c.types?.length), "Choose styles and retreat type", "These power the search filters.", "#styles"),
  ];
  return { score: items.reduce((s, i) => s + (i.done ? i.points : 0), 0), items };
}
