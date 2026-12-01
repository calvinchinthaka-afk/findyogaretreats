"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient, admin } from "@/lib/supabase/server";
import { env } from "@/lib/env";

/** Only allow redirects to pages on this site. */
function safeNext(v: FormDataEntryValue | null): string {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/account";
}

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return host ? `${h.get("x-forwarded-proto") ?? "https"}://${host}` : env.siteUrl;
}

const back = (mode: string, next: string, error: string, from?: FormDataEntryValue | null) =>
  from === "for-hosts"
    ? `/for-hosts?mode=${mode}&error=${encodeURIComponent(error)}#sign-in`
    : `/signin?mode=${mode}&next=${encodeURIComponent(next)}&error=${encodeURIComponent(error)}`;

/** Where someone lands after signing in, by role: moderators and admins, then hosts, then guests. */
async function landing(supabase: Awaited<ReturnType<typeof createClient>>, from?: FormDataEntryValue | null) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "/account";
  const { data: profile } = await supabase.from("profiles").select("roles").eq("id", user.id).maybeSingle<{ roles: string[] }>();
  if (profile?.roles?.some((r) => r === "admin" || r === "moderator")) return "/moderate";
  const { data: host } = await supabase.from("hosts").select("id").eq("user_id", user.id).maybeSingle();
  if (host) return "/host";
  return from === "for-hosts" ? "/host/apply" : "/account";
}

export async function signIn(formData: FormData) {
  const raw = String(formData.get("next") ?? "");
  const next = safeNext(formData.get("next"));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: String(formData.get("email")), password: String(formData.get("password")) });
  if (error) redirect(back("in", next, error.message === "Email not confirmed" ? "Please confirm your email first. Check your inbox." : "Wrong email or password.", formData.get("from")));
  redirect(raw ? next : await landing(supabase, formData.get("from")));
}

export async function signUp(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const password = String(formData.get("password"));
  if (password.length < 10) redirect(back("up", next, "Use at least 10 characters for your password.", formData.get("from")));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: String(formData.get("email")),
    password,
    options: {
      data: {
        first_name: String(formData.get("first_name") || "").trim().slice(0, 80),
        last_name: String(formData.get("last_name") || "").trim().slice(0, 80),
        country: String(formData.get("country") || "").slice(0, 2),
        language: String(formData.get("language") || "en"),
      },
      emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) redirect(back("up", next, error.message, formData.get("from")));
  if (!data.session) redirect(formData.get("from") === "for-hosts" ? "/for-hosts?mode=up&check=1#sign-in" : `/signin?mode=check&next=${encodeURIComponent(next)}`);
  redirect(next);
}

export async function signInWithGoogle(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect(back("in", next, "Google sign-in isn’t available right now."));
  redirect(data.url);
}

export async function sendReset(formData: FormData) {
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(String(formData.get("email")), {
    redirectTo: `${await origin()}/auth/callback?next=/reset-password`,
  });
  redirect("/signin?mode=reset-sent");
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password"));
  if (password.length < 10) redirect("/reset-password?error=short");
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect(`/reset-password?error=${encodeURIComponent(error.message)}`);
  redirect("/account?updated=password");
}

/** Preview deployments only (DEMO_LOGINS=true): one-click sign-in as a demo account. */
export async function demoSignIn(formData: FormData) {
  const role = String(formData.get("role"));
  const emails: Record<string, string> = {
    guest: "guest1@demo.findyogaretreats.com", host: "host1@demo.findyogaretreats.com",
    moderator: "moderator@demo.findyogaretreats.com", admin: "admin@demo.findyogaretreats.com",
  };
  const home: Record<string, string> = { guest: "/account", host: "/host", moderator: "/moderate", admin: "/moderate" };
  if (!env.demoLogins || !emails[role]) redirect("/signin");
  // A one-time sign-in link is created on the server and used straight away, so the
  // demo accounts don't need a password that someone has to share or type.
  const { data, error } = await admin().auth.admin.generateLink({ type: "magiclink", email: emails[role] });
  if (error || !data.properties?.hashed_token) redirect(back("in", "/account", "Demo accounts aren’t set up yet."));
  const supabase = await createClient();
  const { error: e2 } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: data.properties.hashed_token });
  if (e2) redirect(back("in", "/account", "Demo sign-in failed. Please try again."));
  redirect(home[role]);
}
