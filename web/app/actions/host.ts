"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { admin } from "@/lib/supabase/server";
import { getViewer, moderatorEmails, requireHost } from "@/lib/auth";
import { env } from "@/lib/env";
import { stripe } from "@/lib/stripe";
import { sendEmail, button, p, rows } from "@/lib/email";
import { esc, slugify } from "@/lib/format";
import type { Retreat } from "@/lib/types";

const HostForm = z.object({
  name: z.string().trim().min(2).max(120), bio: z.string().trim().max(3000).optional(),
  location: z.string().trim().max(120).optional(), website: z.string().trim().max(200).optional(),
  country: z.string().trim().length(2).toUpperCase(),
});

async function uniqueSlug(table: "hosts" | "retreats", base: string, exceptId?: string): Promise<string> {
  const db = admin();
  let slug = slugify(base), n = 1;
  for (;;) {
    let q = db.from(table).select("id").eq("slug", slug);
    if (exceptId) q = q.neq("id", exceptId);
    const { data } = await q.maybeSingle();
    if (!data) return slug;
    slug = `${slugify(base)}-${++n}`;
  }
}

/** A signed-in user applies to become a host. Moderators are emailed. */
export async function applyAsHost(formData: FormData) {
  const v = await getViewer();
  if (!v) redirect("/signin?mode=up&next=/host/apply");
  if (v.host) redirect("/host");
  const parsed = HostForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/host/apply?error=1");
  const d = parsed.data;
  const db = admin();
  const { data: host, error } = await db.from("hosts").insert({
    user_id: v.id, name: d.name, slug: await uniqueSlug("hosts", d.name), bio: d.bio || null,
    location: d.location || null, website: d.website || null, country: d.country,
  }).select("id").single();
  if (error) { console.error(error); redirect("/host/apply?error=1"); }
  if (v.profile.role === "guest") await db.from("profiles").update({ role: "host" }).eq("id", v.id);
  await sendEmail(await moderatorEmails(), `New host to check: ${d.name}`,
    p("A new host has applied. Please check them before their retreats can go live.") +
    rows([["Name", d.name], ["Location", d.location ?? ""], ["Website", d.website ?? ""], ["Account", v.email]]) +
    button(`${env.siteUrl}/moderate/hosts/${host.id}`, "Review host"));
  redirect("/host?welcome=1");
}

export async function updateHostProfile(formData: FormData) {
  const v = await requireHost();
  const parsed = HostForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/host/profile?error=1");
  const d = parsed.data;
  await admin().from("hosts").update({ name: d.name, bio: d.bio || null, location: d.location || null, website: d.website || null, country: v.host.stripe_account_id ? v.host.country : d.country }).eq("id", v.host.id);
  redirect("/host/profile?saved=1");
}

/** Stripe Connect Express onboarding: hosts add their bank details on Stripe's own pages. */
export async function startPayoutSetup() {
  const v = await requireHost("/host/payouts");
  const db = admin();
  let accountId = v.host.stripe_account_id;
  if (!accountId) {
    const account = await stripe().accounts.create({
      type: "express",
      country: v.host.country,
      email: v.email,
      business_profile: { name: v.host.name, url: v.host.website || undefined, product_description: "Yoga retreats sold on FindYogaRetreats" },
      capabilities: { transfers: { requested: true } },
      ...(v.host.country === "GB" || v.host.country === "US" ? {} : { tos_acceptance: { service_agreement: "recipient" } }),
      metadata: { host_id: v.host.id },
    });
    accountId = account.id;
    await db.from("hosts").update({ stripe_account_id: accountId }).eq("id", v.host.id);
  }
  const link = await stripe().accountLinks.create({
    account: accountId, type: "account_onboarding",
    refresh_url: `${env.siteUrl}/host/payouts?refresh=1`, return_url: `${env.siteUrl}/host/payouts?returned=1`,
  });
  redirect(link.url);
}

export async function openStripeDashboard() {
  const v = await requireHost("/host/payouts");
  if (!v.host.stripe_account_id) redirect("/host/payouts");
  const link = await stripe().accounts.createLoginLink(v.host.stripe_account_id);
  redirect(link.url);
}

/** Re-checks the host's Stripe account (in case the webhook hasn't arrived). */
export async function refreshPayoutStatus(hostId: string, accountId: string) {
  const a = await stripe().accounts.retrieve(accountId);
  const ready = Boolean(a.details_submitted && a.payouts_enabled && a.capabilities?.transfers === "active");
  await admin().from("hosts").update({ payouts_enabled: ready }).eq("id", hostId);
  return { ready, detailsSubmitted: a.details_submitted, requirements: a.requirements?.currently_due ?? [] };
}

// ---------------------------------------------------------------------------
// Retreat editor
// ---------------------------------------------------------------------------
const lines = (s: FormDataEntryValue | null) => String(s ?? "").split(/\n|,/).map((x) => x.trim()).filter(Boolean).slice(0, 30);

const RetreatForm = z.object({
  title: z.string().trim().min(5, "Add a title").max(120),
  summary: z.string().trim().max(300).optional(),
  description: z.string().trim().max(20000).optional(),
  country: z.string().trim().max(80).optional(),
  location: z.string().trim().max(120).optional(),
  level: z.enum(["all", "beginner", "intermediate", "advanced"]),
  days: z.coerce.number().int().min(1).max(60),
  currency: z.enum(["gbp", "eur", "usd"]),
  cancellation_policy: z.enum(["free", "flexible", "moderate"]),
  free_cancel_days: z.coerce.number().int().min(0).max(120),
  deposit_percent: z.coerce.number().int().min(10).max(100),
  balance_due_days: z.coerce.number().int().min(0).max(120),
  booking_mode: z.enum(["instant", "request"]),
});

/** Saves the editor. `intent=submit` also sends it to moderators. */
export async function saveRetreat(formData: FormData) {
  const v = await requireHost();
  const id = String(formData.get("id") || "");
  const intent = String(formData.get("intent") || "save");
  const back = id ? `/host/retreats/${id}` : "/host/retreats/new";
  const parsed = RetreatForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect(`${back}?error=${encodeURIComponent(parsed.error.issues[0].message)}`);
  const d = parsed.data;
  const db = admin();

  let existing: Retreat | null = null;
  if (id) {
    const { data } = await db.from("retreats").select("*").eq("id", id).single<Retreat>();
    if (!data || data.host_id !== v.host.id) redirect("/host/retreats");
    existing = data;
  }

  const images = formData.getAll("images").map(String).filter((u) => u.startsWith("https://")).slice(0, 24);
  const base = {
    ...d, summary: d.summary || null, description: d.description || null, country: d.country || null, location: d.location || null,
    styles: lines(formData.get("styles")), includes: lines(formData.get("includes")), images, updated_at: new Date().toISOString(),
  };

  // Rooms and dates arrive as parallel lists from the editor.
  const roomNames = formData.getAll("room_name").map(String), roomPrices = formData.getAll("room_price").map(String), roomDesc = formData.getAll("room_desc").map(String), roomIds = formData.getAll("room_id").map(String);
  const rooms = roomNames.map((name, i) => ({ id: roomIds[i] || undefined, name: name.trim(), description: roomDesc[i]?.trim() || null, price: Math.round(Number(roomPrices[i]) * 100), sort: i }))
    .filter((r) => r.name && r.price > 0);
  const starts = formData.getAll("date_start").map(String), ends = formData.getAll("date_end").map(String), spaces = formData.getAll("date_spaces").map(String), dateIds = formData.getAll("date_id").map(String);
  const dates = starts.map((s, i) => ({ id: dateIds[i] || undefined, start_date: s, end_date: ends[i] || s, spaces: Math.max(0, Number(spaces[i]) || 0) }))
    .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.start_date) && x.end_date >= x.start_date);

  // Editing a live retreat sends it back to review only when the guest-facing terms change.
  const termsChanged = existing && (["title", "description", "cancellation_policy", "free_cancel_days", "deposit_percent", "balance_due_days"] as const)
    .some((k) => String(existing![k] ?? "") !== String((base as Record<string, unknown>)[k] ?? ""));
  let status = existing?.status ?? "draft";
  if (intent === "submit") status = "pending";
  else if (existing?.status === "approved" && termsChanged) status = "pending";

  let retreatId = id;
  if (existing) {
    await db.from("retreats").update({ ...base, status, ...(status === "pending" && existing.status !== "pending" ? { submitted_at: new Date().toISOString() } : {}) }).eq("id", id);
  } else {
    const { data, error } = await db.from("retreats").insert({ ...base, host_id: v.host.id, slug: await uniqueSlug("retreats", d.title), status, ...(status === "pending" ? { submitted_at: new Date().toISOString() } : {}) }).select("id").single();
    if (error) { console.error(error); redirect(`${back}?error=save`); }
    retreatId = data.id;
  }

  // Rooms: update/insert listed ones, delete removed ones that have no bookings.
  const { data: oldRooms } = await db.from("retreat_rooms").select("id").eq("retreat_id", retreatId);
  for (const r of rooms) {
    if (r.id) await db.from("retreat_rooms").update({ name: r.name, description: r.description, price: r.price, sort: r.sort }).eq("id", r.id).eq("retreat_id", retreatId);
    else await db.from("retreat_rooms").insert({ retreat_id: retreatId, name: r.name, description: r.description, price: r.price, sort: r.sort });
  }
  for (const old of oldRooms ?? []) if (!rooms.some((r) => r.id === old.id)) await db.from("retreat_rooms").delete().eq("id", old.id).then(() => undefined, () => undefined);
  const { data: oldDates } = await db.from("retreat_dates").select("id").eq("retreat_id", retreatId);
  for (const x of dates) {
    if (x.id) await db.from("retreat_dates").update({ start_date: x.start_date, end_date: x.end_date, spaces: x.spaces }).eq("id", x.id).eq("retreat_id", retreatId);
    else await db.from("retreat_dates").insert({ retreat_id: retreatId, start_date: x.start_date, end_date: x.end_date, spaces: x.spaces });
  }
  for (const old of oldDates ?? []) if (!dates.some((x) => x.id === old.id)) await db.from("retreat_dates").delete().eq("id", old.id).then(() => undefined, () => undefined);

  if (status === "pending" && existing?.status !== "pending") {
    await sendEmail(await moderatorEmails(), `Retreat to review: ${d.title}`,
      p(`${esc(v.host.name)} ${existing ? "changed" : "submitted"} a retreat. Please check it before it goes live.`) +
      rows([["Retreat", d.title], ["Host", v.host.name], ["Host status", v.host.status], ["Where", [d.location, d.country].filter(Boolean).join(", ")]]) +
      button(`${env.siteUrl}/moderate/retreats/${retreatId}`, "Review retreat"));
  }
  redirect(`/host/retreats/${retreatId}?saved=${status === "pending" && existing?.status !== "pending" ? "submitted" : "1"}`);
}

export async function archiveRetreat(formData: FormData) {
  const v = await requireHost();
  const id = String(formData.get("id"));
  await admin().from("retreats").update({ status: "archived" }).eq("id", id).eq("host_id", v.host.id);
  redirect("/host/retreats?archived=1");
}
