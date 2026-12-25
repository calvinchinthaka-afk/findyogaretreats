"use server";
import { detailsFromForm, detailsText, ROOM_KINDS, BEDS, ROOM_FEATURES } from "@/lib/retreat-details";
import { redirect } from "next/navigation";
import { z } from "zod";
import { admin } from "@/lib/supabase/server";
import { addRole, getViewer, moderatorEmails, requireHost } from "@/lib/auth";
import { env, isConfigured } from "@/lib/env";
import { stripe } from "@/lib/stripe";
import { notify } from "@/lib/emails";
import { slugify, today } from "@/lib/format";
import { minDepositPence } from "@/lib/money.ts";
import { scanFields } from "@/lib/scan.ts";
import { contentOf } from "@/lib/retreat-content.ts";
import { applicationFromForm } from "@/lib/host-application.ts";
import { recomputeHostStatus, syncStripeAccount } from "@/lib/verification";
import { LANGS } from "@/lib/teachers";
import type { Retreat, RetreatContent } from "@/lib/types";

const str = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max) || null;
/** Back to the form with a message. The message goes before any #section, or the page never receives it. */
const fail = (path: string, msg: string): never => {
  const [page, hash] = path.split("#");
  redirect(`${page}${page.includes("?") ? "&" : "?"}error=${encodeURIComponent(msg)}${hash ? `#${hash}` : ""}`);
};
const csv = (f: FormData, k: string, max = 300) => (str(f, k, max) ?? "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 12);
const webLink = (v: string | null) => { if (!v) return null; try { const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`); return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.href : null; } catch { return null; } };
const noContacts = (path: string, fields: Record<string, string | string[] | null>) => {
  const found = scanFields(fields);
  if (found.length) fail(path, `Please remove contact details or links (${found.map((x) => x.match).join(", ")}). Guests message you through FindYogaRetreats.`);
};

async function uniqueSlug(table: "hosts" | "retreats" | "teachers", base: string, exceptId?: string): Promise<string> {
  const db = admin();
  let slug = slugify(base), n = 1;
  for (;;) {
    let q = db.from(table).select("id").eq("slug", slug);
    if (exceptId) q = q.neq("id", exceptId);
    if (!(await q.maybeSingle()).data) return slug;
    slug = `${slugify(base)}-${++n}`;
  }
}

// ---------------------------------------------------------------------------
// Host account
// ---------------------------------------------------------------------------
export async function applyAsHost(f: FormData) {
  const v = await getViewer();
  if (!v) redirect("/signin?mode=up&next=/host/apply");
  if (v.host) redirect("/host");
  const name = str(f, "name", 120);
  const country = str(f, "country", 2);
  if (!name || name.length < 2 || !country) fail("/host/apply", "Please add your name and payout country.");
  const application = applicationFromForm(f);
  if (!application.type) fail("/host/apply", "Please choose what kind of host you are.");
  if (!application.agreed_at) fail("/host/apply", "Please agree to the host standards to continue.");
  noContacts("/host/apply", { bio: str(f, "bio", 3000) });
  const db = admin();
  const { data: host, error } = await db.from("hosts").insert({
    user_id: v.id, name, slug: await uniqueSlug("hosts", name!), bio: str(f, "bio", 3000), location: str(f, "location", 120),
    website: str(f, "website", 200), country: country!.toUpperCase(), application,
  }).select("id, slug").single();
  if (error) fail("/host/apply", "Couldn’t create your host account. Please try again.");
  await addRole(v.id, "host");
  if (f.get("is_teacher") === "on") {
    const person = [v.profile.first_name, v.profile.last_name].filter(Boolean).join(" ") || name!;
    await db.from("teachers").insert({ user_id: v.id, host_id: host!.id, slug: await uniqueSlug("teachers", person), display_name: person, location: str(f, "location", 120), styles: csv(f, "styles"), years_teaching: Number(f.get("years_teaching")) || null });
    await addRole(v.id, "teacher");
  }
  await notify.moderators(await moderatorEmails(), `New host: ${name}`, `/moderate/hosts/${host!.id}`, "A new host has signed up. Their checks will arrive in the verification queue.");
  redirect("/host/verification?welcome=1");
}

export async function updateHostProfile(f: FormData) {
  const v = await requireHost("/host/profile");
  const photo = str(f, "photo_url");
  noContacts("/host/profile", { bio: str(f, "bio", 3000) });
  await admin().from("hosts").update({
    name: str(f, "name", 120) ?? v.host.name, bio: str(f, "bio", 3000), location: str(f, "location", 120), website: str(f, "website", 200),
    photo_url: photo?.startsWith("https://") ? photo : null,
    country: v.host.stripe_account_id ? v.host.country : (str(f, "country", 2) ?? v.host.country).toUpperCase(),
  }).eq("id", v.host.id);
  redirect("/host/profile?saved=1");
}

export async function saveTeacherStory(f: FormData) {
  const v = await requireHost("/host/profile");
  const db = admin();
  const keys = ["started", "why", "inspires", "style", "suits", "take_home", "fun_fact"];
  const story = Object.fromEntries(keys.map((k) => [k, str(f, `story_${k}`, 1500)]).filter(([, x]) => x));
  const fields = {
    display_name: str(f, "display_name", 120) ?? v.host.name, styles: csv(f, "styles"),
    location: str(f, "teacher_location", 120), country: str(f, "teacher_country", 80), expertise: csv(f, "expertise"), tagline: str(f, "tagline", 160),
    years_teaching: Number(f.get("years_teaching")) || null, languages: [...new Set([...f.getAll("languages").map(String).filter((x) => x in LANGS), ...csv(f, "other_languages", 100).map((x) => x.toLowerCase()).filter((x) => /^[a-z]{2,3}$/.test(x))])],
    certifications: (str(f, "certifications", 1000) ?? "").split("\n").map((x) => x.trim()).filter(Boolean).map((name) => ({ name })),
    story, photo_url: str(f, "teacher_photo") ?? null,
  };
  const { data: t } = await db.from("teachers").select("id").eq("user_id", v.id).maybeSingle();
  if (!fields.languages.length) fields.languages = ["en"];
  noContacts("/host/profile", { story: Object.values(story).join("\n"), tagline: fields.tagline, location: fields.location, expertise: fields.expertise });
  if (t) await db.from("teachers").update(fields).eq("id", t.id);
  else { await db.from("teachers").insert({ ...fields, user_id: v.id, host_id: v.host.id, slug: await uniqueSlug("teachers", fields.display_name) }); await addRole(v.id, "teacher"); }
  redirect("/host/profile?saved=teacher");
}

// ---------------------------------------------------------------------------
// Payouts (Stripe Connect Express) and verification
// ---------------------------------------------------------------------------
export async function startPayoutSetup() {
  const v = await requireHost("/host/payouts");
  if (!isConfigured.stripe()) fail("/host/payouts", "Payments aren’t connected on this site yet.");
  const db = admin();
  let accountId = v.host.stripe_account_id;
  if (!accountId) {
    const account = await stripe().accounts.create({
      type: "express", country: v.host.country, email: v.email,
      business_profile: { name: v.host.name, product_description: "Yoga retreats sold through FindYogaRetreats" },
      capabilities: { transfers: { requested: true } },
      ...(["GB", "US"].includes(v.host.country) ? {} : { tos_acceptance: { service_agreement: "recipient" } }),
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
  redirect((await stripe().accounts.createLoginLink(v.host.stripe_account_id)).url);
}

export async function refreshPayoutStatus(accountId: string) {
  const a = await stripe().accounts.retrieve(accountId);
  await syncStripeAccount(a);
  return { ready: Boolean(a.details_submitted && a.payouts_enabled), requirements: a.requirements?.currently_due ?? [] };
}

/** Certificate or insurance: the file is uploaded from the browser to the private bucket first. */
export async function submitDocument(f: FormData) {
  const v = await requireHost("/host/verification");
  const type = String(f.get("type"));
  const path = String(f.get("path") ?? "");
  if (!["certificate", "insurance"].includes(type) || !path.startsWith(`${v.id}/`)) fail("/host/verification", "Please choose a file to upload.");
  const expires = str(f, "expires_at", 10);
  if (type === "insurance" && (!expires || expires <= today())) fail("/host/verification", "Please add the insurance expiry date (in the future).");
  await admin().from("verifications").insert({ host_id: v.host.id, type, status: "pending", evidence_path: path, note: str(f, "note", 500), expires_at: expires });
  await recomputeHostStatus(v.host.id);
  await notify.moderators(await moderatorEmails(), `Document to check: ${v.host.name}`, `/moderate/hosts/${v.host.id}`, `A ${type} was uploaded and needs checking.`);
  redirect("/host/verification?sent=" + type);
}

export async function requestVenueCall(f: FormData) {
  const v = await requireHost("/host/verification");
  await admin().from("verifications").insert({ host_id: v.host.id, type: "venue_call", status: "requested", note: str(f, "note", 500) });
  await recomputeHostStatus(v.host.id);
  await notify.moderators(await moderatorEmails(), `Venue call to book: ${v.host.name}`, `/moderate/hosts/${v.host.id}`, "A host asked for their venue video call.");
  redirect("/host/verification?sent=venue_call");
}

// ---------------------------------------------------------------------------
// Venues and rooms
// ---------------------------------------------------------------------------
export async function saveVenue(f: FormData) {
  const v = await requireHost("/host/venues");
  const db = admin();
  const id = str(f, "id", 40);
  const name = str(f, "name", 120), country = str(f, "country", 80);
  if (!name || !country) fail("/host/venues", "Venue name and country are required.");
  const tz = str(f, "timezone", 60) ?? "Europe/London";
  try { new Intl.DateTimeFormat("en-GB", { timeZone: tz }); } catch { fail("/host/venues", `“${tz}” isn’t a time zone. Use one like Europe/Lisbon.`); }
  const row = {
    name, country, region: str(f, "region", 120), timezone: tz, wifi: str(f, "wifi", 200), house_rules: str(f, "house_rules", 2000),
    lat: Number(f.get("lat")) || null, lng: Number(f.get("lng")) || null,
  };
  let venueId = id;
  if (id) {
    const { data } = await db.from("venues").select("host_id").eq("id", id).single();
    if (data?.host_id !== v.host.id) redirect("/host/venues");
    await db.from("venues").update(row).eq("id", id);
  } else {
    venueId = (await db.from("venues").insert({ ...row, host_id: v.host.id }).select("id").single()).data!.id;
  }
  const ids = f.getAll("room_id").map(String), names = f.getAll("room_name").map(String), types = f.getAll("room_type").map(String), beds = f.getAll("room_beds").map(String);
  const { data: old } = await db.from("rooms").select("id").eq("venue_id", venueId);
  const keep = new Set<string>();
  for (let i = 0; i < names.length; i++) {
    if (!names[i].trim()) continue;
    const r = { name: names[i].trim().slice(0, 60), type: types[i] === "private" ? "private" : "shared", beds: Math.max(1, Math.min(20, Number(beds[i]) || 1)), sort: i };
    if (ids[i]) { keep.add(ids[i]); await db.from("rooms").update(r).eq("id", ids[i]).eq("venue_id", venueId); }
    else await db.from("rooms").insert({ ...r, venue_id: venueId });
  }
  const gone = (old ?? []).filter((x) => !keep.has(x.id)).map((x) => x.id);
  if (gone.length) await db.from("rooms").delete().in("id", gone);
  redirect(`/host/venues?saved=${venueId}`);
}

// ---------------------------------------------------------------------------
// Retreat listing: content goes through moderation as a version; the last
// approved version stays live while a new one is reviewed.
// ---------------------------------------------------------------------------
const list = (f: FormData, k: string) => String(f.get(k) ?? "").split(/\n|,/).map((x) => x.trim()).filter(Boolean).slice(0, 30);

const Content = z.object({
  title: z.string().trim().min(5, "Add a title (5+ characters)").max(120),
  summary: z.string().trim().max(300).nullable(), description: z.string().trim().max(20000).nullable(),
  country: z.string().trim().max(80).nullable(), location: z.string().trim().max(120).nullable(),
  level: z.enum(["all", "beginner", "intermediate", "advanced"]), days: z.coerce.number().int().min(1).max(60),
  cancellation_policy: z.enum(["flexible", "moderate", "strict"]), balance_rule: z.enum(["30_days_before", "on_arrival"]),
});

export async function saveListing(f: FormData) {
  const v = await requireHost();
  const db = admin();
  const id = str(f, "id", 40);
  const intent = String(f.get("intent") ?? "save");
  const back = id ? `/host/retreats/${id}` : "/host/retreats/new";
  const parsed = Content.safeParse({
    title: str(f, "title", 120) ?? "", summary: str(f, "summary", 300), description: str(f, "description", 20000), country: str(f, "country", 80),
    location: str(f, "location", 120), level: f.get("level"), days: f.get("days"), cancellation_policy: f.get("cancellation_policy"), balance_rule: f.get("balance_rule"),
  });
  if (!parsed.success) fail(back, parsed.error!.issues[0].message);
  const content: RetreatContent = {
    ...parsed.data!, styles: list(f, "styles"), inclusions: list(f, "inclusions"),
    types: f.getAll("types").map(String).filter((t) => ["beginner", "women_only", "meditation_silent", "detox_wellness", "surf_yoga", "luxury", "teacher_training"].includes(t)),
    images: f.getAll("images").map(String).filter((u) => u.startsWith("https://")).slice(0, 24),
  };
  const venueId = str(f, "venue_id", 40);
  const flags = scanFields({ title: content.title, summary: content.summary, description: content.description, inclusions: content.inclusions });

  let retreat: Retreat | null = null;
  if (id) {
    retreat = (await db.from("retreats").select("*").eq("id", id).single<Retreat>()).data;
    if (!retreat || retreat.host_id !== v.host.id) redirect("/host/retreats");
  } else {
    retreat = (await db.from("retreats").insert({ ...content, host_id: v.host.id, venue_id: venueId, slug: await uniqueSlug("retreats", content.title), status: "draft" }).select("*").single<Retreat>()).data;
    if (!retreat) fail(back, "Couldn’t save. Please try again.");
  }
  const r = retreat!;
  const priceLink = str(f, "price_check_url", 400);
  if (priceLink && !webLink(priceLink)) fail(back, "The price link doesn’t look like a web address. Use one like https://yoursite.com/retreat.");
  await db.from("retreats").update({ venue_id: venueId, price_check_url: webLink(priceLink) }).eq("id", r.id);
  // Never-published retreats keep their working copy on the retreat itself (nobody else can see it).
  if (!r.published_version_id) await db.from("retreats").update({ ...content, updated_at: new Date().toISOString() }).eq("id", r.id);

  // One open version at a time: update it, or start a new one.
  const { data: open } = await db.from("retreat_versions").select("id, status, content, scan_flags").eq("retreat_id", r.id).in("status", ["draft", "changes_needed", "in_review"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const submitting = intent === "submit";
  // The page details (programme, food, team…) are saved from their own form: carry them over, with any flags on them.
  const details = (open?.content as RetreatContent | undefined)?.details ?? r.details;
  const detailFlags = ((open?.scan_flags as { field: string }[] | undefined) ?? []).filter((x) => x.field === "details");
  const row = { content: { ...content, ...(details ? { details } : {}) }, scan_flags: [...flags, ...detailFlags], status: submitting ? "in_review" : open?.status === "in_review" ? "in_review" : "draft", ...(submitting ? { submitted_at: new Date().toISOString() } : {}) };
  let versionId: string;
  if (open) { await db.from("retreat_versions").update(row).eq("id", open.id); versionId = open.id; }
  else versionId = (await db.from("retreat_versions").insert({ ...row, retreat_id: r.id, created_by: v.id }).select("id").single()).data!.id;

  if (submitting) {
    if (r.status !== "live") await db.from("retreats").update({ status: "in_review", submitted_at: new Date().toISOString() }).eq("id", r.id);
    await notify.moderators(await moderatorEmails(), `Listing to review: ${content.title}`, `/moderate/retreats/${r.id}?version=${versionId}`,
      `${v.host.name} ${r.published_version_id ? "changed a live listing" : "submitted a new listing"}${flags.length ? ` (${flags.length} automatic flag${flags.length > 1 ? "s" : ""})` : ""}.`);
  }
  redirect(`/host/retreats/${r.id}?saved=${submitting ? "submitted" : "draft"}`);
}

/** Dates and prices change straight away (they don't change what the listing says). */
export async function saveDates(f: FormData) {
  const v = await requireHost();
  const db = admin();
  const retreatId = String(f.get("retreat_id"));
  const back = `/host/retreats/${retreatId}#dates`;
  const { data: r } = await db.from("retreats").select("id, host_id, status, title, slug, balance_rule").eq("id", retreatId).single();
  if (!r || r.host_id !== v.host.id) redirect("/host/retreats");
  const ids = f.getAll("date_id").map(String), starts = f.getAll("date_start").map(String), ends = f.getAll("date_end").map(String);
  const caps = f.getAll("date_capacity").map(String), prices = f.getAll("date_price").map(String), deps = f.getAll("date_deposit").map(String), sts = f.getAll("date_status").map(String);
  const { data: old } = await db.from("retreat_dates").select("id").eq("retreat_id", retreatId);
  const keep = new Set<string>();
  let added = 0;
  for (let i = 0; i < starts.length; i++) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(starts[i])) continue;
    const price = Math.round(Number(prices[i]) * 100), deposit = Math.round(Number(deps[i]) * 100);
    if (!(price > 0) || !(deposit > 0) || deposit > price) fail(back, "Each date needs a price and a deposit no bigger than the price.");
    if (r.balance_rule === "on_arrival" && deposit < minDepositPence(price, env.rates)) fail(back, `With “rest on arrival”, the deposit must be at least ${(env.rates.commission + 0.03) * 100}% of the price, so it covers commission.`);
    const row = { start_date: starts[i], end_date: ends[i] && ends[i] >= starts[i] ? ends[i] : starts[i], capacity: Math.max(0, Math.min(200, Number(caps[i]) || 0)), price_pp_pence: price, deposit_pp_pence: deposit, status: ["open", "closed", "cancelled"].includes(sts[i]) ? sts[i] : "open" };
    if (ids[i]) { keep.add(ids[i]); await db.from("retreat_dates").update(row).eq("id", ids[i]).eq("retreat_id", retreatId); }
    else { await db.from("retreat_dates").insert({ ...row, retreat_id: retreatId }); added++; }
  }
  for (const x of (old ?? []).filter((d) => !keep.has(d.id))) {
    const { count } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("retreat_date_id", x.id).in("status", ["confirmed", "completed", "pending_payment"]);
    if (count) fail(back, "A date with bookings can’t be deleted. Close it instead, or cancel the bookings first.");
    await db.from("retreat_dates").delete().eq("id", x.id);
  }
  if (added && r.status === "live") {
    const { data: followers } = await db.from("host_follows").select("profile:profiles(email)").eq("host_id", v.host.id);
    for (const x of followers ?? []) await notify.newDates((x.profile as unknown as { email: string }).email, v.host.name, r.title, r.slug);
  }
  redirect(`/host/retreats/${retreatId}?saved=dates#dates`);
}

/** The rest of the retreat page (programme, food, team, location, travel, FAQs). Checked with the listing. */
export async function saveDetails(f: FormData) {
  const v = await requireHost();
  const db = admin();
  const id = String(f.get("retreat_id"));
  const back = `/host/retreats/${id}`;
  const { data: r } = await db.from("retreats").select("*").eq("id", id).single<Retreat>();
  if (!r || r.host_id !== v.host.id) redirect("/host/retreats");
  const details = detailsFromForm(f);
  const flags = scanFields({ details: detailsText(details) });
  const submitting = f.get("intent") === "submit";
  if (!r.published_version_id) await db.from("retreats").update({ details, updated_at: new Date().toISOString() }).eq("id", id);
  const { data: open } = await db.from("retreat_versions").select("id, status, content, scan_flags").eq("retreat_id", id).in("status", ["draft", "changes_needed", "in_review"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const base = contentOf((open?.content as RetreatContent | undefined) ?? r);
  const content = { ...base, details };
  const allFlags = [...((open?.scan_flags as unknown[]) ?? []).filter((x) => (x as { field: string }).field !== "details"), ...flags];
  const row = { content, scan_flags: allFlags, status: submitting ? "in_review" : open?.status === "in_review" ? "in_review" : "draft", ...(submitting ? { submitted_at: new Date().toISOString() } : {}) };
  let versionId: string;
  if (open) { await db.from("retreat_versions").update(row).eq("id", open.id); versionId = open.id; }
  else versionId = (await db.from("retreat_versions").insert({ ...row, retreat_id: id, created_by: v.id }).select("id").single()).data!.id;
  if (submitting) {
    if (r.status !== "live") await db.from("retreats").update({ status: "in_review", submitted_at: new Date().toISOString() }).eq("id", id);
    await notify.moderators(await moderatorEmails(), `Listing to review: ${content.title}`, `/moderate/retreats/${id}?version=${versionId}`, `${v.host.name} updated the retreat page details.`);
  }
  redirect(`${back}?saved=${submitting ? "submitted" : "details"}#details`);
}

export async function saveRoomOptions(f: FormData) {
  const v = await requireHost();
  const db = admin();
  const retreatId = String(f.get("retreat_id"));
  const { data: r } = await db.from("retreats").select("host_id").eq("id", retreatId).single();
  if (!r || r.host_id !== v.host.id) redirect("/host/retreats");
  const ids = f.getAll("opt_id").map(String), names = f.getAll("opt_name").map(String), sup = f.getAll("opt_supplement").map(String), desc = f.getAll("opt_desc").map(String);
  const kinds = f.getAll("opt_kind").map(String), beds = f.getAll("opt_bed").map(String), sleeps = f.getAll("opt_sleeps").map(String), sizes = f.getAll("opt_size").map(String), feats = f.getAll("opt_features").map(String), photos = f.getAll("opt_photos").map(String);
  const { data: old } = await db.from("retreat_room_options").select("id").eq("retreat_id", retreatId);
  const keep = new Set<string>();
  for (let i = 0; i < names.length; i++) {
    if (!names[i].trim()) continue;
    const row = { name: names[i].trim().slice(0, 80), description: desc[i]?.trim().slice(0, 1500) || null, supplement_pence: Math.max(0, Math.round(Number(sup[i]) * 100) || 0), sort: i, active: true,
      kind: Object.keys(ROOM_KINDS).includes(kinds[i]) ? kinds[i] : "shared", bed: Object.keys(BEDS).includes(beds[i]) ? beds[i] : null,
      sleeps: Math.max(1, Math.min(20, Number(sleeps[i]) || 1)), size_m2: Number(sizes[i]) > 0 ? Math.min(2000, Math.round(Number(sizes[i]))) : null,
      features: (feats[i] ?? "").split("|").filter((x) => ROOM_FEATURES.includes(x)), photos: (photos[i] ?? "").split("|").filter((u) => u.startsWith("https://")).slice(0, 8) };
    if (ids[i]) { keep.add(ids[i]); await db.from("retreat_room_options").update(row).eq("id", ids[i]).eq("retreat_id", retreatId); }
    else await db.from("retreat_room_options").insert({ ...row, retreat_id: retreatId });
  }
  // Options already booked are hidden rather than deleted.
  const gone = (old ?? []).filter((x) => !keep.has(x.id)).map((x) => x.id);
  if (gone.length) await db.from("retreat_room_options").update({ active: false }).in("id", gone);
  redirect(`/host/retreats/${retreatId}?saved=rooms#rooms`);
}

export async function archiveRetreat(f: FormData) {
  const v = await requireHost();
  await admin().from("retreats").update({ status: "archived" }).eq("id", String(f.get("id"))).eq("host_id", v.host.id);
  redirect("/host/retreats?archived=1");
}
