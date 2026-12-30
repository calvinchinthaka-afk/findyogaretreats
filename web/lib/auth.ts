import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient, admin } from "./supabase/server";
import { env, isConfigured } from "./env";
import { usableRoles } from "./demo.ts";
import type { Host, Profile, Role } from "./types";

export interface Viewer { id: string; email: string; profile: Profile; host: Host | null }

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
  return { id: user.id, email, profile: { ...profile!, roles: usableRoles(email, profile!.roles, env.demoStaff) }, host: host ?? null };
});

export const hasRole = (v: Viewer | null, ...roles: Role[]) => !!v && v.profile.roles.some((r) => roles.includes(r));
export const isModerator = (v: Viewer | null) => hasRole(v, "moderator", "admin");
export const isAdmin = (v: Viewer | null) => hasRole(v, "admin");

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
  if (!isModerator(v)) redirect("/account?error=not-moderator");
  return v;
}

/** Everyone who should hear about things to moderate. */
export async function moderatorEmails(): Promise<string[]> {
  const { data } = await admin().from("profiles").select("email").overlaps("roles", ["moderator", "admin"]);
  return Array.from(new Set([...(data ?? []).map((r) => r.email as string), ...env.moderatorEmails]));
}

export async function addRole(userId: string, role: Role) {
  const db = admin();
  const { data } = await db.from("profiles").select("roles").eq("id", userId).single();
  const roles = Array.from(new Set([...((data?.roles as Role[]) ?? ["guest"]), role]));
  await db.from("profiles").update({ roles }).eq("id", userId);
}
