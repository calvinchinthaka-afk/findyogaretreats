import { cache } from "react";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
import { teacherChecks, type Cert, type VerificationRow } from "@/lib/teacher-checks";
import type { Check } from "@/components/VerifiedBadge";

export type TeacherCardData = {
  id: string; slug: string; display_name: string; photo_url: string | null; styles: string[]; expertise: string[];
  years_teaching: number | null; languages: string[]; location: string | null; country: string | null; tagline: string | null; featured: boolean;
  host_id: string | null; certifications: Cert[]; checks: Check[]; checkedOn: string | null;
};

export type TeacherFilters = { country?: string; style?: string; expertise?: string; years?: number; lang?: string };

export const LANGS: Record<string, string> = {
  en: "English", id: "Indonesian", pt: "Portuguese", es: "Spanish", el: "Greek", hi: "Hindi", th: "Thai", fr: "French",
  ar: "Arabic", si: "Sinhala", de: "German", it: "Italian", nl: "Dutch", ja: "Japanese",
};
export const langName = (code: string) => LANGS[code] ?? code.toUpperCase();

const COLS = "id, slug, display_name, photo_url, styles, expertise, years_teaching, languages, location, country, tagline, featured, host_id, certifications, is_sample";

/** Teachers for Find a teacher, featured first. */
export async function listTeachers(f: TeacherFilters = {}, limit = 60): Promise<TeacherCardData[]> {
  if (!isConfigured.supabase()) return [];
  let q = admin().from("teachers").select(COLS);
  if (f.country) q = q.eq("country", f.country);
  if (f.style) q = q.contains("styles", [f.style]);
  if (f.expertise) q = q.contains("expertise", [f.expertise]);
  if (f.lang) q = q.contains("languages", [f.lang]);
  if (f.years) q = q.gte("years_teaching", f.years);
  const { data } = await q.order("featured", { ascending: false }).order("years_teaching", { ascending: false, nullsFirst: false }).limit(limit);
  const all = (data ?? []) as (Omit<TeacherCardData, "checks" | "checkedOn"> & { is_sample: boolean })[];
  const [shown, checked] = await Promise.all([onlyPublic(all), withChecks(all)]);
  const ok = new Set(shown.map((t) => t.id));
  return checked.filter((t) => ok.has(t.id));
}

/** Teachers are listed once their host has passed our checks (or they're preview samples). */
export async function onlyPublic<T extends { host_id: string | null; is_sample: boolean }>(list: T[]): Promise<T[]> {
  const ids = [...new Set(list.map((t) => t.host_id).filter((x): x is string => !!x))];
  const { data } = ids.length ? await admin().from("hosts").select("id").in("id", ids).eq("verification_status", "verified") : { data: [] };
  const ok = new Set((data ?? []).map((h) => h.id as string));
  return list.filter((t) => t.is_sample || (t.host_id && ok.has(t.host_id)));
}

export async function featuredTeachers(n = 6) {
  return (await listTeachers({}, 30)).filter((t) => t.featured).slice(0, n);
}

/** Every listed teacher, remembered for the request. */
export const allTeachers = cache(() => listTeachers({}, 500));

/** Values for the filter menus, from the teachers we have. */
export async function teacherOptions() {
  const all = await allTeachers();
  const uniq = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b));
  return {
    countries: uniq(all.map((t) => t.country).filter((c): c is string => !!c)),
    styles: uniq(all.flatMap((t) => t.styles)),
    expertise: uniq(all.flatMap((t) => t.expertise)),
    languages: uniq(all.flatMap((t) => t.languages)).map((c) => [c, langName(c)] as const).sort((a, b) => a[1].localeCompare(b[1])),
  };
}

/** Add the Verified badge details (certificates plus the host's passed checks). */
export async function withChecks<T extends { host_id: string | null; certifications: Cert[] }>(list: T[]): Promise<(T & { checks: Check[]; checkedOn: string | null })[]> {
  const hostIds = [...new Set(list.map((t) => t.host_id).filter((x): x is string => !!x))];
  const { data } = hostIds.length
    ? await admin().from("verifications").select("host_id, type, status, note, checked_at, expires_at").in("host_id", hostIds)
    : { data: [] as VerificationRow[] };
  const rows = (data ?? []) as VerificationRow[];
  return list.map((t) => ({ ...t, ...teacherChecks(t.certifications ?? [], rows.filter((r) => r.host_id === t.host_id)) }));
}
