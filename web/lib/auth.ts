import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient, admin } from "./supabase/server";
import { isConfigured } from "./env";
import type { Host, Profile } from "./types";

export interface Viewer { id: string; email: string; profile: Profile; host: Host | null }

/** Who is signed in (or null). Cached per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  if (!isConfigured.supabase()) return null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const db = admin();
  let { data: profile } = await db.from("profiles").select("*").eq("id", user.id).maybeSingle<Profile>();
  if (!profile) {
    // Profile trigger missed (e.g. user created before the migration): create it now.
    const row = { id: user.id, email: user.email!, full_name: (user.user_metadata?.full_name as string) ?? null };
    ({ data: profile } = await db.from("profiles").upsert(row).select("*").single<Profile>());
  }
  const { data: host } = await db.from("hosts").select("*").eq("user_id", user.id).maybeSingle<Host>();
  return { id: user.id, email: user.email!, profile: profile!, host: host ?? null };
});

export async function requireViewer(next = "/account"): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect(`/signin?next=${encodeURIComponent(next)}`);
  return v;
}

/** Signed-in user with a host profile (any status). Sends others to the host application. */
export async function requireHost(next = "/host"): Promise<Viewer & { host: Host }> {
  const v = await requireViewer(next);
  if (!v.host) redirect("/host/apply");
  return v as Viewer & { host: Host };
}

export function isModerator(v: Viewer | null): boolean {
  return !!v && (v.profile.role === "moderator" || v.profile.role === "admin");
}

export async function requireModerator(next = "/moderate"): Promise<Viewer> {
  const v = await requireViewer(next);
  if (!isModerator(v)) redirect("/account?error=not-moderator");
  return v;
}

/** Email addresses of everyone who should hear about things to moderate. */
export async function moderatorEmails(): Promise<string[]> {
  const { env } = await import("./env");
  const { data } = await admin().from("profiles").select("email").in("role", ["moderator", "admin"]);
  return Array.from(new Set([...(data ?? []).map((r) => r.email as string), ...env.moderatorEmails]));
}
