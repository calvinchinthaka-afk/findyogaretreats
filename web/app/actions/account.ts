"use server";
import { withoutStock } from "@/lib/picture-check.ts";
import { isPhotoUrl } from "@/lib/retreat-details";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/auth";

const s = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max) || null;

export async function saveSettings(f: FormData) {
  const v = await requireViewer("/account/settings");
  const lang = String(f.get("preferred_language"));
  const db = admin(), marketing = f.get("marketing") === "on";
  const { data: before } = await db.from("profiles").select("marketing_opt_in").eq("id", v.id).maybeSingle();
  const { error } = await db.from("profiles").update({
    first_name: s(f, "first_name", 80), last_name: s(f, "last_name", 80), country_of_residence: s(f, "country", 2),
    preferred_language: ["en", "de", "es", "fr"].includes(lang) ? lang : "en", marketing_opt_in: marketing,
  }).eq("id", v.id);
  // The newsletter goes to its own list, so the tick has to change that too.
  const email = v.email.toLowerCase(), now = new Date().toISOString();
  const { error: e2 } = marketing === !!before?.marketing_opt_in ? { error: null } : marketing
    ? await db.from("newsletter_subscribers").upsert({ email, source: "settings", unsubscribed_at: null }, { onConflict: "email" })
    : await db.from("newsletter_subscribers").update({ unsubscribed_at: now }).eq("email", email).is("unsubscribed_at", null);
  if (error || e2) redirect("/account/settings?error=1");
  redirect("/account/settings?saved=1");
}

const PUBLIC_FIELDS = ["profile", "photo", "bio", "yoga_level", "favourite_styles", "why_yoga", "retreat_goals"];

export async function saveProfile(f: FormData) {
  const v = await requireViewer("/account/profile");
  const visibility = Object.fromEntries(PUBLIC_FIELDS.map((k) => [k, f.get(`pub_${k}`) === "on"]));
  const sent = s(f, "photo_url", 500), { data: was } = await admin().from("profiles").select("photo_url").eq("id", v.id).maybeSingle();
  const { error } = await admin().from("profiles").update({
    bio: s(f, "bio", 1000), yoga_level: s(f, "yoga_level", 40), why_yoga: s(f, "why_yoga", 1000), retreat_goals: s(f, "retreat_goals", 1000),
    favourite_styles: String(f.get("favourite_styles") ?? "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 10),
    ...withoutStock({ photo_url: isPhotoUrl(sent) ? sent : null }, was),
    visibility,
  }).eq("id", v.id);
  if (error) redirect("/account/profile?error=1");
  redirect("/account/profile?saved=1");
}

/** GDPR: remove optional health information at any time. */
export async function deleteHealthInfo() {
  const v = await requireViewer("/account/settings");
  await admin().from("guest_private_details").update({ health_notes: null, health_consent: false, health_consent_at: null }).eq("user_id", v.id);
  redirect("/account/settings?saved=health");
}
