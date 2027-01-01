"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient, admin } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { safePath } from "@/lib/safe-next.ts";
import { landing } from "@/lib/landing";
import { mergeSaved } from "@/lib/saves";
import { DEMO_DOMAIN, demoRoles, isDemoEmail } from "@/lib/demo.ts";
import { getViewer, isModerator } from "@/lib/auth";
import { staffDid } from "@/lib/record";
import { notify } from "@/lib/emails";
import { p } from "@/lib/email";
import { looksLikeBot } from "@/lib/limits.ts";
import { say } from "@/lib/say.ts";

/** Only allow redirects to pages on this site. */
const safeNext = (v: FormDataEntryValue | null) => safePath(v);

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return host ? `${h.get("x-forwarded-proto") ?? "https"}://${host}` : env.siteUrl;
}

const back = (mode: string, next: string, error: string, from?: FormDataEntryValue | null) =>
  from === "for-hosts"
    ? `/for-hosts?mode=${mode}&error=${say(error)}#sign-in`
    : `/signin?mode=${mode}&next=${encodeURIComponent(next)}&error=${say(error)}`;

export async function signIn(formData: FormData) {
  const raw = String(formData.get("next") ?? "");
  const next = safeNext(formData.get("next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: String(formData.get("email")), password: String(formData.get("password")) });
  if (error) redirect(back("in", next, error.message === "Email not confirmed" ? "Please confirm your email first. Check your inbox." : "Wrong email or password.", formData.get("from")));
  await mergeSaved(data.user!.id);
  redirect(raw ? next : await landing(data.user!.id, formData.get("from") === "for-hosts"));
}

export async function signUp(formData: FormData) {
  const next = safeNext(formData.get("next"));
  // A robot is told the same as everyone else, and no account is made.
  if (looksLikeBot(formData)) redirect(`/signin?mode=check&next=${encodeURIComponent(next)}`);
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
  await mergeSaved(data.session.user.id);
  redirect(next);
}

export async function signInWithGoogle(formData: FormData) {
  const raw = String(formData.get("next") ?? "");
  const next = safeNext(raw);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    // No page asked for: the callback sends each person to their own area.
    options: { redirectTo: `${await origin()}/auth/callback${raw ? `?next=${encodeURIComponent(next)}` : ""}` },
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
  const v = await getViewer();
  if (v && isDemoEmail(v.email)) redirect(`/reset-password?error=${say("Example accounts are shared, so they don’t have a password.")}`);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  // Staff with two-step login prove it is them with a code first.
  if (error?.code === "insufficient_aal") redirect("/signin/code?next=/reset-password");
  if (error) redirect(`/reset-password?error=${say(error.message)}`);
  redirect("/account?updated=password");
}

/** While DEMO_LOGINS is on: one-click sign-in as a demo guest or host. Moderator and admin also need DEMO_STAFF_LOGINS. */
export async function demoSignIn(formData: FormData) {
  const role = String(formData.get("role"));
  const emails: Record<string, string> = {
    guest: `guest1${DEMO_DOMAIN}`, host: `host1${DEMO_DOMAIN}`, moderator: `moderator${DEMO_DOMAIN}`, admin: `admin${DEMO_DOMAIN}`,
  };
  const home: Record<string, string> = { guest: "/account", host: "/host", moderator: "/moderate", admin: "/moderate" };
  if (!demoRoles(env.demoLogins, env.demoStaff).includes(role)) redirect("/signin");
  // A one-time sign-in link is created on the server and used straight away, so the
  // demo accounts don't need a password that someone has to share or type.
  const { data, error } = await admin().auth.admin.generateLink({ type: "magiclink", email: emails[role] });
  if (error || !data.properties?.hashed_token) redirect(back("in", "/account", "Demo accounts aren’t set up yet."));
  const supabase = await createClient();
  const { data: demo, error: e2 } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: data.properties.hashed_token });
  if (e2) redirect(back("in", "/account", "Demo sign-in failed. Please try again."));
  if (demo.user) await mergeSaved(demo.user.id);
  redirect(home[role]);
}

/** Called once a phone has been added to or removed from two-step login: it goes in the activity log, and the person gets an email in case it wasn't them. */
export async function twoStepChanged(added: boolean): Promise<void> {
  const v = await getViewer();
  if (!v || !v.coded || !isModerator(v)) return;
  await staffDid(v, { entity: "profile", id: v.id, action: added ? "two_step_add" : "two_step_remove", label: [v.profile.first_name, v.profile.last_name].filter(Boolean).join(" ") || v.email });
  await notify.host(v.email, added ? "A phone was added to your two-step login" : "A phone was removed from your two-step login", p("This was for your staff account on FindYogaRetreats. If it wasn’t you, change your password now and tell an admin."), "/reset-password", "Change my password");
}
