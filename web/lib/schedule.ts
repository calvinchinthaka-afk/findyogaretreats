// Schedule builder: a first draft made from the listing, which the host then edits. Pure functions.
import { addDays, daysBetween } from "./format.ts";
import type { ScheduleDay } from "./types";

export const TEMPLATES: Record<string, { label: string; colours: { ink: string; accent: string; paper: string } }> = {
  classic: { label: "Classic forest", colours: { ink: "#23402f", accent: "#c4693d", paper: "#fffdf9" } },
  ocean: { label: "Ocean", colours: { ink: "#1f3b4d", accent: "#3e8ea6", paper: "#f7fbfc" } },
  sunset: { label: "Sunset", colours: { ink: "#4a2a2a", accent: "#e08a4f", paper: "#fff8f1" } },
  stone: { label: "Stone (prints well in black and white)", colours: { ink: "#222222", accent: "#666666", paper: "#ffffff" } },
};

export function draftSchedule(o: { start: string; end: string; styles: string[]; inclusions: string[] }): ScheduleDay[] {
  const n = Math.max(1, daysBetween(o.start, o.end) + 1);
  const style = o.styles[0] ?? "Yoga";
  const meals = o.inclusions.some((i) => /meal|breakfast|food|dinner/i.test(i));
  const fmt = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(o.start, i);
    if (i === 0) return { title: `Day 1 · ${fmt(date)} · Arrival`, items: [
      { time: "14:00", title: "Arrivals and check-in", kind: "travel" as const }, { time: "17:30", title: "Welcome circle", kind: "activity" as const },
      { time: "18:00", title: `Gentle ${style}`, kind: "yoga" as const }, ...(meals ? [{ time: "19:30", title: "Welcome dinner", kind: "meal" as const }] : []),
    ] };
    if (i === n - 1 && n > 1) return { title: `Day ${i + 1} · ${fmt(date)} · Departure`, items: [
      { time: "07:30", title: `Closing ${style} practice`, kind: "yoga" as const }, ...(meals ? [{ time: "09:00", title: "Breakfast", kind: "meal" as const }] : []),
      { time: "11:00", title: "Check-out and goodbyes", kind: "travel" as const },
    ] };
    return { title: `Day ${i + 1} · ${fmt(date)}`, items: [
      { time: "07:00", title: "Meditation and breathwork", kind: "yoga" as const }, { time: "07:45", title: `Morning ${style}`, kind: "yoga" as const },
      ...(meals ? [{ time: "09:30", title: "Breakfast", kind: "meal" as const }] : []), { time: "10:30", title: "Free time", kind: "free" as const },
      ...(meals ? [{ time: "13:00", title: "Lunch", kind: "meal" as const }] : []), { time: "16:00", title: "Workshop or excursion", kind: "activity" as const },
      { time: "17:30", title: "Yin and relaxation", kind: "yoga" as const }, ...(meals ? [{ time: "19:30", title: "Dinner", kind: "meal" as const }] : []),
    ] };
  });
}
