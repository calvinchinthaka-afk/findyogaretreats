"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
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

const back = (mode: string, next: string, error: string) =>
  `/signin?mode=${mode}&next=${encodeURIComponent(next)}&error=${encodeURIComponent(error)}`;

export async function signIn(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: String(formData.get("email")), password: String(formData.get("password")) });
  if (error) redirect(back("in", next, error.message === "Email not confirmed" ? "Please confirm your email first. Check your inbox." : "Wrong email or password."));
  redirect(next);
}

export async function signUp(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const password = String(formData.get("password"));
  if (password.length < 10) redirect(back("up", next, "Use at least 10 characters for your password."));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: String(formData.get("email")),
    password,
    options: {
      data: { full_name: String(formData.get("name") || "").trim() },
      emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) redirect(back("up", next, error.message));
  if (!data.session) redirect(`/signin?mode=check&next=${encodeURIComponent(next)}`);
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
