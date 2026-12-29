import "server-only";
import { admin } from "@/lib/supabase/server";

/** Where someone lands after signing in, by role: moderators and admins, then hosts, then guests. */
export async function landing(userId: string, forHosts = false): Promise<string> {
  const db = admin();
  const [{ data: profile }, { data: host }] = await Promise.all([
    db.from("profiles").select("roles").eq("id", userId).maybeSingle<{ roles: string[] }>(),
    db.from("hosts").select("id").eq("user_id", userId).maybeSingle(),
  ]);
  if (profile?.roles?.some((r) => r === "admin" || r === "moderator")) return "/moderate";
  if (host) return "/host";
  return forHosts ? "/host/apply" : "/account";
}
