"use server";
import { isPhotoUrl, ROOM_KINDS, BEDS, ROOM_FEATURES } from "@/lib/retreat-details";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { addRole, getViewer, moderatorEmails, requireHost } from "@/lib/auth";
import { env, isConfigured } from "@/lib/env";
import { stripe } from "@/lib/stripe";
import { notify } from "@/lib/emails";
import { longDate, slugify, today } from "@/lib/format";
import { minDepositPence } from "@/lib/money.ts";
import { scanFields } from "@/lib/scan.ts";
import { contentFromForm, isPublished, scanContent, submitProblems } from "@/lib/retreat-form.ts";
import { openFromForm, pence, rulesFromForm } from "@/lib/booking-options.ts";
import { syncOpenDates } from "@/lib/open-calendar";
import { applicationFromForm } from "@/lib/host-application.ts";
import { INSURANCES, REGISTERS, type CheckDetails } from "@/lib/registers";
import { recomputeHostStatus, syncStripeAccount } from "@/lib/verification";
import { langCode } from "@/lib/languages.ts";
import { timeZoneFor } from "@/lib/world-places.ts";
import { mediaFromForm } from "@/lib/teacher-media.ts";
import type { Retreat } from "@/lib/types";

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
  const { media, error: badVideo } = mediaFromForm(f);
  if (badVideo) fail("/host/profile", badVideo);
  const story = Object.fromEntries(keys.map((k) => [k, str(f, `story_${k}`, 1500)]).filter(([, x]) => x));
  const fields = {
    display_name: str(f, "display_name", 120) ?? v.host.name, styles: csv(f, "styles"),
    location: str(f, "teacher_location", 120), country: str(f, "teacher_country", 80), expertise: csv(f, "expertise"), tagline: str(f, "tagline", 160),
    years_teaching: Number(f.get("years_teaching")) || null, languages: [...new Set(csv(f, "languages").map((x) => langCode(x.slice(0, 40))))],
    certifications: (str(f, "certifications", 1000) ?? "").split("\n").map((x) => x.trim()).filter(Boolean).map((name) => ({ name })),
    story, photo_url: str(f, "teacher_photo") ?? null, media,
  };
  const { data: t } = await db.from("teachers").select("id, certifications").eq("user_id", v.id).maybeSingle<{ id: string; certifications: { name: string; body?: string; verified?: boolean }[] | null }>();
  // Keep what our team has recorded about each certificate.
  fields.certifications = fields.certifications.map((c) => t?.certifications?.find((o) => o.name === c.name) ?? c);
  if (!fields.languages.length) fields.languages = ["en"];
  noContacts("/host/profile", { story: Object.values(story).join("\n"), tagline: fields.tagline, location: fields.location, expertise: fields.expertise });
  const { error } = t
    ? await db.from("teachers").update(fields).eq("id", t.id)
    : await db.from("teachers").insert({ ...fields, user_id: v.id, host_id: v.host.id, slug: await uniqueSlug("teachers", fields.display_name) });
  if (error) { console.error(error); fail("/host/profile", "Couldn’t save your teacher page. Please try again."); }
  if (!t) await addRole(v.id, "teacher");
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
    }).catch((e) => { console.error("[stripe account]", e); return null; });
    if (!account) return fail("/host/payouts", "Stripe couldn’t open an account for your payout country. Check the country on your profile, or message us and we’ll help.");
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
  const back = `/host/verification#check-${type}`;
  if (!["certificate", "insurance", "other_insurance"].includes(type)) fail("/host/verification", "Please choose what you’re sending.");
  if (!path.startsWith(`${v.id}/`) || path.includes("..")) fail(back, "Please choose a file or take a photo first.");
  const isDate = (d: string | null) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  const expires = str(f, "expires_at", 10), starts = str(f, "starts", 10);
  const insurance = type !== "certificate";
  if (insurance && (!isDate(expires) || expires! <= today())) fail(back, "Please add the date the insurance ends. It must be in the future.");
  if (starts && (!isDate(starts) || (expires && starts >= expires))) fail(back, "The start date must be before the end date.");
  const register = str(f, "register", 10), kind = str(f, "kind", 40);
  if (type === "other_insurance" && !INSURANCES.includes(kind ?? "")) fail(back, "Please choose which insurance this is.");
  if (type === "certificate" && !Object.hasOwn(REGISTERS, register ?? "")) fail(back, "Please choose the register you’re on, or “Not on a register”.");
  const details: CheckDetails = Object.fromEntries(Object.entries(insurance
    ? { insurer: str(f, "insurer", 120), policy: str(f, "policy", 60), starts, ...(type === "other_insurance" ? { kind } : {}) }
    : { register, number: str(f, "number", 60) }).filter(([, x]) => x));
  const { error } = await admin().from("verifications").insert({ host_id: v.host.id, type, status: "pending", evidence_path: path, note: str(f, "note", 500), expires_at: insurance ? expires : null, details });
  if (error) { console.error(error); fail(back, "Couldn’t send it. Please try again."); }
  await recomputeHostStatus(v.host.id);
  await notify.moderators(await moderatorEmails(), `Document to check: ${v.host.name}`, `/moderate/hosts/${v.host.id}`, `${type === "certificate" ? "A teaching certificate" : type === "insurance" ? "A public liability certificate" : `${kind} insurance`} was uploaded and needs checking.`);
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
/** Adds a venue from inside the retreat form: just the name and place. The rest is filled in under Venues & rooms. */
export async function addVenue(f: FormData): Promise<{ ok: true; venue: { id: string; name: string } } | { ok: false; error: string }> {
  const v = await requireHost("/host/venues");
  const db = admin();
  const name = str(f, "name", 120), country = str(f, "country", 80), region = str(f, "region", 120);
  if (!name || name.length < 2 || !country) return { ok: false, error: "Add the venue’s name and country." };
  const found = scanFields({ name });
  if (found.length) return { ok: false, error: `Please remove contact details or links (${found.map((x) => x.match).join(", ")}).` };
  const { data: mine } = await db.from("venues").select("id, name").eq("host_id", v.host.id);
  const same = (mine ?? []).find((x) => x.name.trim().toLowerCase() === name.toLowerCase());
  if (same) return { ok: true, venue: same };
  if ((mine ?? []).length >= 50) return { ok: false, error: "You have 50 venues already. Remove one under Venues & rooms first." };
  const { data, error } = await db.from("venues").insert({ host_id: v.host.id, name, country, region, timezone: timeZoneFor(region, country) ?? "Europe/London" }).select("id, name").single();
  return error || !data ? { ok: false, error: "Couldn’t add the venue. Please try again." } : { ok: true, venue: data };
}

export async function saveVenue(f: FormData) {
  const v = await requireHost("/host/venues");
  const db = admin();
  const id = str(f, "id", 40);
  const name = str(f, "name", 120), country = str(f, "country", 80);
  if (!name || !country) fail("/host/venues", "Venue name and country are required.");
  const tz = str(f, "timezone", 60) ?? timeZoneFor(str(f, "region", 120), country!) ?? "Europe/London";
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
// These are called by the form in the browser and answer with a result, so a
// mistake never wipes what the host has typed.
// ---------------------------------------------------------------------------
export type SaveResult = { ok: true; note?: string } | { ok: false; error: string };
const no = (error: string): SaveResult => ({ ok: false, error });
const contacts = (text: string): SaveResult | null => {
  const found = scanFields({ text });
  return found.length ? no(`Please remove contact details or links (${found.map((x) => x.match).join(", ")}). Guests message you through FindYogaRetreats.`) : null;
};

/** Step one of a new retreat: just enough to have something to save into. */
export async function startRetreat(f: FormData) {
  const v = await requireHost("/host/retreats/new");
  const title = str(f, "title", 120);
  if (!title || title.length < 5) fail("/host/retreats/new", "Add a title of at least 5 characters. You can change it later.");
  const days = Math.max(1, Math.min(60, Math.round(Number(f.get("days"))) || 7));
  const { data: venue } = await admin().from("venues").select("id").eq("host_id", v.host.id).limit(1).maybeSingle();
  const { data: r } = await admin().from("retreats").insert({ host_id: v.host.id, venue_id: venue?.id ?? null, slug: await uniqueSlug("retreats", title!), status: "draft",
    title, days, country: str(f, "country", 80), location: str(f, "location", 120), level: "all", cancellation_policy: "moderate", balance_rule: "30_days_before" }).select("id").single();
  if (!r) fail("/host/retreats/new", "Couldn’t save. Please try again.");
  redirect(`/host/retreats/${r!.id}`);
}

async function ownRetreat(id: string): Promise<{ v: Awaited<ReturnType<typeof requireHost>>; r: Retreat } | null> {
  const v = await requireHost();
  const { data: r } = await admin().from("retreats").select("*").eq("id", id).maybeSingle<Retreat>();
  return r && r.host_id === v.host.id ? { v, r } : null;
}
const NOT_YOURS = "We couldn’t find that retreat in your account. Refresh the page and try again.";

/** Everything guests read. "auto" and "save" keep a draft; "submit" sends it to our team. */
export async function saveRetreat(f: FormData): Promise<SaveResult> {
  const own = await ownRetreat(String(f.get("id")));
  if (!own) return no(NOT_YOURS);
  const { v, r } = own;
  const db = admin();
  const intent = String(f.get("intent") ?? "save");
  const submitting = intent === "submit";
  const content = contentFromForm(f);
  if (content.title.length < 5) return no("Add a title of at least 5 characters, then we can save.");
  const problems = submitting ? submitProblems(content) : [];
  if (problems.length) return no(`Not sent yet. ${problems.map((x) => x.text).join(". ")}.`);
  if (submitting && content.balance_rule === "on_arrival") {
    const { data: ds } = await db.from("retreat_dates").select("start_date, price_pp_pence, deposit_pp_pence").eq("retreat_id", r.id).eq("status", "open").gte("start_date", today()).order("start_date");
    const short = (ds ?? []).find((d) => depositTooLow({ ...r, balance_rule: "on_arrival" }, d.price_pp_pence, d.deposit_pp_pence));
    if (short) return no(`Not sent yet. ${longDate(short.start_date)}: ${depositTooLow({ ...r, balance_rule: "on_arrival" }, short.price_pp_pence, short.deposit_pp_pence)}`);
  }
  const flags = scanContent(content);
  const now = new Date().toISOString();

  const { data: open } = await db.from("retreat_versions").select("id, status").eq("retreat_id", r.id).in("status", ["draft", "changes_needed", "in_review"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  // Never change a version under our team's eyes without the host saying so.
  if (intent === "auto" && open?.status === "in_review") return no("Our team is checking this version. Press “Save changes” to take it back to a draft.");

  // The venue and the price link aren't part of the checked version, so autosave leaves them alone on a live retreat.
  if (intent !== "auto" || !isPublished(r)) {
    const venueId = str(f, "venue_id", 40), priceLink = str(f, "price_check_url", 400);
    if (priceLink && !webLink(priceLink) && intent !== "auto") return no("The price link doesn’t look like a web address. Use one like https://yoursite.com/retreat.");
    const { data: venue } = venueId ? await db.from("venues").select("id").eq("id", venueId).eq("host_id", v.host.id).maybeSingle() : { data: null };
    const { error } = await db.from("retreats").update({ venue_id: venue?.id ?? null, ...(priceLink && !webLink(priceLink) ? {} : { price_check_url: webLink(priceLink) }) }).eq("id", r.id);
    if (error) return no("Couldn’t save. Please try again.");
  }
  // Never-published retreats keep their working copy on the retreat itself (nobody else can see it).
  if (!isPublished(r)) {
    const { error } = await db.from("retreats").update({ ...content, updated_at: now }).eq("id", r.id);
    if (error) return no("Couldn’t save. Please try again.");
  }

  // One open version at a time: update it, or start a new one.
  const row = { content, scan_flags: flags, status: submitting ? "in_review" : open?.status === "changes_needed" ? "changes_needed" : "draft", ...(submitting ? { submitted_at: now } : {}) };
  const { data: version, error } = open
    ? await db.from("retreat_versions").update(row).eq("id", open.id).select("id").single()
    : await db.from("retreat_versions").insert({ ...row, retreat_id: r.id, created_by: v.id }).select("id").single();
  if (error || !version) return no("Couldn’t save. Please try again.");

  if (submitting) {
    if (r.status !== "live") await db.from("retreats").update({ status: "in_review", submitted_at: now }).eq("id", r.id);
    await notify.moderators(await moderatorEmails(), `Listing to review: ${content.title}`, `/moderate/retreats/${r.id}?version=${version.id}`,
      `${v.host.name} ${isPublished(r) ? "changed a live listing" : "submitted a new listing"}${flags.length ? ` (${flags.length} automatic flag${flags.length > 1 ? "s" : ""})` : ""}.`);
  }
  else if (open?.status === "in_review" && r.status === "in_review") await db.from("retreats").update({ status: "draft" }).eq("id", r.id);
  return { ok: true };
}

/** With "rest on arrival" we only ever hold the deposit, so it has to cover our commission. */
const depositTooLow = (r: Retreat, price: number, deposit: number) =>
  r.balance_rule === "on_arrival" && deposit < minDepositPence(price, env.rates) ? `With “rest on arrival”, the deposit must be at least ${Math.round((env.rates.commission + 0.03) * 100)}% of the price, so it covers commission.` : null;

/** Dates and prices change straight away (they don't change what the listing says). */
export async function saveDates(f: FormData): Promise<SaveResult> {
  const own = await ownRetreat(String(f.get("retreat_id")));
  if (!own) return no(NOT_YOURS);
  const { v, r } = own;
  const db = admin();
  const col = (k: string) => f.getAll(k).map(String);
  const ids = col("date_id"), starts = col("date_start"), ends = col("date_end"), caps = col("date_capacity"), prices = col("date_price"), deps = col("date_deposit"), sts = col("date_status");
  const earlies = col("date_early_price"), untils = col("date_early_until"), bys = col("date_book_by");
  const isDay = (s?: string) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "");
  // Check every row before saving any of them.
  const rows: { id: string; row: Record<string, unknown> }[] = [];
  for (let i = 0; i < starts.length; i++) {
    if (!isDay(starts[i])) { if (prices[i] || ids[i]) return no("Each date needs a start date."); continue; }
    const day = longDate(starts[i]);
    const price = pence(prices[i]), deposit = pence(deps[i]), early = pence(earlies[i]) || null, until = isDay(untils[i]) ? untils[i] : null, by = isDay(bys[i]) ? bys[i] : null;
    if (!price || !deposit || deposit > price) return no(`${day}: add a price, and a deposit no bigger than the price.`);
    if (!early !== !until) return no(`${day}: for an early bird price, add both the price and its last day.`);
    if (early && (early >= price || early < deposit)) return no(`${day}: the early bird price must be below the full price, and not below the deposit.`);
    if (until && until >= starts[i]) return no(`${day}: the early bird price has to end before the retreat starts.`);
    if (by && by >= starts[i]) return no(`${day}: the last day to book has to be before the retreat starts.`);
    const low = depositTooLow(r, price, deposit);
    if (low) return no(low);
    rows.push({ id: ids[i] ?? "", row: { start_date: starts[i], end_date: isDay(ends[i]) && ends[i] >= starts[i] ? ends[i] : starts[i], capacity: Math.max(0, Math.min(200, Math.round(Number(caps[i])) || 0)), price_pp_pence: price, deposit_pp_pence: deposit,
      early_price_pp_pence: early, early_until: until, book_by: by, status: ["open", "closed", "cancelled"].includes(sts[i]) ? sts[i] : "open" } });
  }
  const { data: old } = await db.from("retreat_dates").select("id, start_date, end_date, status").eq("retreat_id", r.id).eq("source", "host");
  // Guests booked these days, and their refunds and payouts are worked out from them.
  const moved = rows.filter((x) => { const o = (old ?? []).find((d) => d.id === x.id); return o && (o.start_date !== x.row.start_date || o.end_date !== x.row.end_date || (x.row.status === "cancelled" && o.status !== "cancelled")); });
  if (moved.length) {
    const { data: booked, error } = await db.from("bookings").select("retreat_date_id").in("retreat_date_id", moved.map((x) => x.id)).in("status", ["confirmed", "pending_payment"]).limit(1);
    if (error) return no("Couldn’t check your bookings. Please try again.");
    const o = booked?.length ? (old ?? []).find((d) => d.id === booked[0].retreat_date_id) : null;
    if (o) return no(`${longDate(o.start_date)} has bookings, so its days can’t change and it can’t be set to Cancelled. Set it to Closed to stop new bookings, or cancel those bookings first in Bookings & guests, so guests get their refund.`);
  }
  const keep = new Set(rows.map((x) => x.id).filter(Boolean));
  const gone = (old ?? []).filter((d) => !keep.has(d.id)).map((d) => d.id as string);
  if (gone.length) {
    const { count } = await db.from("bookings").select("id", { count: "exact", head: true }).in("retreat_date_id", gone);
    if (count) return no("A date with bookings can’t be removed. Set it to Closed instead, or cancel the bookings first. Refresh the page to bring the date back.");
  }
  for (const x of rows) {
    const { error } = x.id ? await db.from("retreat_dates").update(x.row).eq("id", x.id).eq("retreat_id", r.id) : await db.from("retreat_dates").insert({ ...x.row, retreat_id: r.id });
    if (error) return no("Couldn’t save every date. Please check them and try again.");
  }
  if (gone.length) await db.from("retreat_dates").delete().in("id", gone);
  if (r.booking_options?.open?.on) await syncOpenDates(r.id).catch((e) => console.error("open calendar", e));   // the hourly job tries again
  if (rows.some((x) => !x.id) && r.status === "live") {
    const { data: followers } = await db.from("host_follows").select("profile:profiles(email)").eq("host_id", v.host.id);
    for (const x of followers ?? []) await notify.newDates((x.profile as unknown as { email: string }).email, v.host.name, r.title, r.slug);
  }
  return { ok: true };
}

/** Guests can arrive all year: we keep the dates for the next 12 months on sale. */
export async function saveOpenCalendar(f: FormData): Promise<SaveResult> {
  const own = await ownRetreat(String(f.get("retreat_id")));
  if (!own) return no(NOT_YOURS);
  const read = openFromForm(f);
  if (read.error !== undefined) return no(read.error);
  const open = read.value;
  if (open.on) {
    const low = depositTooLow(own.r, Math.max(open.price_pence, ...open.seasons.map((s) => s.price_pence)), open.deposit_pence);
    if (low) return no(low);
  }
  const { error } = await admin().from("retreats").update({ booking_options: { ...(own.r.booking_options ?? {}), open } }).eq("id", own.r.id);
  if (error) return no("Couldn’t save. Please try again.");
  try {
    const n = await syncOpenDates(own.r.id);
    return { ok: true, note: open.on ? (n ? `${n} arrival date${n === 1 ? " is" : "s are"} on sale.` : "No arrival dates fit these settings. Check the arrival days and blocked times.") : undefined };
  } catch { return no("Your settings are saved, but the calendar didn’t update. Press Save again."); }
}

/** Extras, transfers, extra nights, notice and date changes. Live straight away, for new bookings only. */
export async function saveBookingRules(f: FormData): Promise<SaveResult> {
  const own = await ownRetreat(String(f.get("retreat_id")));
  if (!own) return no(NOT_YOURS);
  const read = rulesFromForm(f);
  if (read.error !== undefined) return no(read.error);
  const bad = contacts((read.value.extras ?? []).flatMap((x) => [x.name, x.about]).filter(Boolean).join("\n"));
  if (bad) return bad;
  const open = own.r.booking_options?.open;
  const { error } = await admin().from("retreats").update({ booking_options: { ...read.value, ...(open ? { open } : {}) } }).eq("id", own.r.id);
  return error ? no("Couldn’t save. Please try again.") : { ok: true };
}

export async function saveRoomOptions(f: FormData): Promise<SaveResult> {
  const own = await ownRetreat(String(f.get("retreat_id")));
  if (!own) return no(NOT_YOURS);
  const db = admin();
  const retreatId = own.r.id;
  const col = (k: string) => f.getAll(k).map(String);
  const ids = col("opt_id"), names = col("opt_name"), sup = col("opt_supplement"), desc = col("opt_desc"), kinds = col("opt_kind"), beds = col("opt_bed"), sleeps = col("opt_sleeps"), sizes = col("opt_size"), feats = col("opt_features"), photos = col("opt_photos"), qty = col("opt_quantity");
  const bad = contacts([...names, ...desc].join("\n"));
  if (bad) return bad;
  const { data: old } = await db.from("retreat_room_options").select("id").eq("retreat_id", retreatId);
  const keep = new Set<string>();
  for (let i = 0; i < names.length; i++) {
    if (!names[i].trim()) continue;
    const row = { name: names[i].trim().slice(0, 80), description: desc[i]?.trim().slice(0, 1500) || null, supplement_pence: pence(sup[i]), sort: i, active: true,
      kind: Object.keys(ROOM_KINDS).includes(kinds[i]) ? kinds[i] : "shared", bed: Object.keys(BEDS).includes(beds[i]) ? beds[i] : null,
      sleeps: Math.max(1, Math.min(20, Math.round(Number(sleeps[i])) || 1)), size_m2: Number(sizes[i]) > 0 ? Math.min(2000, Math.round(Number(sizes[i]))) : null,
      quantity: Number(qty[i]) >= 1 ? Math.min(200, Math.round(Number(qty[i]))) : null,
      features: (feats[i] ?? "").split("|").filter((x) => ROOM_FEATURES.includes(x)), photos: (photos[i] ?? "").split("|").filter(isPhotoUrl).slice(0, 8) };
    if (ids[i]) keep.add(ids[i]);
    const { error } = ids[i] ? await db.from("retreat_room_options").update(row).eq("id", ids[i]).eq("retreat_id", retreatId) : await db.from("retreat_room_options").insert({ ...row, retreat_id: retreatId });
    if (error) return no(`Couldn’t save “${row.name}”. Please try again.`);
  }
  // Options already booked are hidden rather than deleted.
  const gone = (old ?? []).filter((x) => !keep.has(x.id)).map((x) => x.id);
  if (gone.length) await db.from("retreat_room_options").update({ active: false }).in("id", gone);
  return { ok: true };
}

export async function archiveRetreat(f: FormData) {
  const v = await requireHost();
  const db = admin();
  const { data: r } = await db.from("retreats").update({ status: "archived" }).eq("id", String(f.get("id"))).eq("host_id", v.host.id).select("id").maybeSingle();
  // Nothing left to check, so take it out of our team's queue.
  if (r) await db.from("retreat_versions").update({ status: "draft" }).eq("retreat_id", r.id).eq("status", "in_review");
  redirect("/host/retreats?archived=1");
}
