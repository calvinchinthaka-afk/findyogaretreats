import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient, admin } from "./supabase/server";
import { env, isConfigured } from "./env";
import { allowedRoles } from "./two-step.ts";
import { exampleShut } from "./demo.ts";
import { areasOf, type Area } from "./staff.ts";
import type { Host, Profile, Role } from "./types";

/** needsCode: a member of staff who hasn't entered the code from their phone yet, so their staff powers are off. */
export interface Viewer { id: string; email: string; profile: Profile; host: Host | null; needsCode: boolean; coded: boolean }

/** Who is signed in (or null). Cached per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  if (!isConfigured.supabase()) return null;
  const supabase = await createClient();
  // The id is read from the signed session, so all three questions can be asked at once. Supabase still has the last word on who it is.
  const { data: claims } = await supabase.auth.getClaims();
  const id = claims?.claims.sub;
  if (!id) return null;
  const db = admin();
  const [{ data: { user } }, found, { data: host }] = await Promise.all([
    supabase.auth.getUser(),
    db.from("profiles").select("*").eq("id", id).maybeSingle<Profile>(),
    db.from("hosts").select("*").eq("user_id", id).maybeSingle<Host>(),
  ]);
  if (!user || user.id !== id) return null;
  let profile = found.data;
  if (!profile) {
    // Signed up before the database trigger existed: create the profile now.
    ({ data: profile } = await db.from("profiles").upsert({ id: user.id, email: user.email! }).select("*").single<Profile>());
  }
  const email = user.email!;
  if (exampleShut(email, env.demoLogins)) return null;
  const level = claims.claims.aal, { roles, needsCode } = allowedRoles(email, profile!.roles, level, env.demoStaff);
  return { id: user.id, email, profile: { ...profile!, roles }, host: host ?? null, needsCode, coded: level === "aal2" };
});

export const hasRole = (v: Viewer | null, ...roles: Role[]) => !!v && v.profile.roles.some((r) => roles.includes(r));
export const isModerator = (v: Viewer | null) => hasRole(v, "moderator", "admin");
export const isAdmin = (v: Viewer | null) => hasRole(v, "admin");
/** The staff areas this person may use. Admins have them all. */
export const staffAreas = (v: Viewer | null): Area[] => (v ? areasOf(v.profile.roles, v.profile.staff_areas) : []);
/** True if this person may use at least one of these staff areas. */
export const staffCan = (v: Viewer | null, ...areas: Area[]) => staffAreas(v).some((a) => areas.includes(a));

export function displayName(p: Pick<Profile, "first_name" | "last_name" | "email">, full = false): string {
  const name = [p.first_name, full ? p.last_name : p.last_name?.charAt(0) ? `${p.last_name.charAt(0)}.` : null].filter(Boolean).join(" ");
  return name || p.email.split("@")[0];
}

export async function requireViewer(next = "/account"): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect(`/signin?next=${encodeURIComponent(next)}`);
  return v;
}

/** Signed-in user with a host account. Others go to the host sign-up. */
export async function requireHost(next = "/host"): Promise<Viewer & { host: Host }> {
  const signedIn = await getViewer();
  if (!signedIn) redirect(`/for-hosts?next=${encodeURIComponent(next)}#sign-in`);
  const v = signedIn;
  if (!v.host) redirect("/host/apply");
  return v as Viewer & { host: Host };
}

export async function requireModerator(next = "/moderate"): Promise<Viewer> {
  const v = await requireViewer(next);
  if (v.needsCode) redirect(`/signin/code?next=${encodeURIComponent(next)}`);
  if (!isModerator(v)) redirect("/account?error=not-moderator");
  return v;
}

/** Staff who may use one of these areas. Everyone else goes back to their own staff pages. */
export async function requireArea(...areas: Area[]): Promise<Viewer> {
  const v = await requireModerator();
  if (!staffCan(v, ...areas)) redirect("/moderate?error=area");
  return v;
}

export async function requireAdmin(): Promise<Viewer> {
  const v = await requireModerator();
  if (!isAdmin(v)) redirect("/moderate?error=admin");
  return v;
}

/** Everyone who looks after this area, so people only hear about work they can open. */
export async function moderatorEmails(area: Area): Promise<string[]> {
  const { data } = await admin().from("profiles").select("email, roles, staff_areas").overlaps("roles", ["moderator", "admin"]);
  const staff = (data ?? []).filter((r) => areasOf(r.roles as string[], r.staff_areas as string[]).includes(area));
  return Array.from(new Set([...staff.map((r) => r.email as string), ...env.moderatorEmails]));
}

export async function addRole(userId: string, role: Role) {
  const db = admin();
  const { data } = await db.from("profiles").select("roles").eq("id", userId).single();
  const roles = Array.from(new Set([...((data?.roles as Role[]) ?? ["guest"]), role]));
  await db.from("profiles").update({ roles }).eq("id", userId);
}
