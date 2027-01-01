"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { admin } from "@/lib/supabase/server";
import { getViewer, isAdmin } from "@/lib/auth";
import { hostDid, staffDid } from "@/lib/record";
import { change } from "@/lib/activity.ts";
import { env } from "@/lib/env";
import { getRetreatBySlug, getRetreatById, isBookable } from "@/lib/retreats";
import { chosenExtras, chosenNights, moveBlock } from "@/lib/booking-options.ts";
import { moveOptions } from "@/lib/moves";
import { addDays, dateRange, today } from "@/lib/format";
import { BALANCE_DAYS, quote } from "@/lib/pricing.ts";
import { loadBooking, newRef, startCheckout, VOUCHER_CHANGED, type FullBooking, cancelBooking, afterMove, releaseOwnHold } from "@/lib/bookings";
import { say } from "@/lib/say.ts";
import { mixesExample } from "@/lib/demo.ts";
import { chosenVoucher } from "@/lib/vouchers";
import { splitWithVoucher } from "@/lib/voucher.ts";

const Details = z.object({
  slug: z.string(), date: z.string().uuid(), room: z.string().optional(), guests: z.coerce.number().int().min(1).max(8),
  first_name: z.string().trim().min(1).max(80), last_name: z.string().trim().min(1).max(80),
  country: z.string().trim().length(2), phone: z.string().trim().min(6).max(40),
  date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  agree: z.literal("on"), extras: z.string().max(600).optional(), nights: z.string().max(3).optional(), expect: z.coerce.number().int(), expect_card: z.coerce.number().int().optional(),
});

/** Checkout step 1: saves the booking-stage details, holds the places and opens Stripe. */
export async function startBooking(formData: FormData) {
  const raw = Object.fromEntries(formData) as Record<string, string>;
  const back = `/book/${raw.slug}?date=${raw.date}&room=${raw.room ?? ""}&guests=${raw.guests}&extras=${encodeURIComponent(raw.extras ?? "")}&nights=${encodeURIComponent(raw.nights ?? "")}`;
  const v = await getViewer();
  if (!v) redirect(`/signin?next=${encodeURIComponent(back)}`);
  const parsed = Details.safeParse(raw);
  if (!parsed.success) redirect(`${back}&error=${parsed.error.issues[0].path[0] === "agree" ? "agree" : "details"}`);
  const d = parsed.data;

  const r = await getRetreatBySlug(d.slug);
  const date = r?.dates.find((x) => x.id === d.date);
  if (!r || !date || !isBookable(r)) redirect(`${back}&error=unavailable`);
  // Nobody can book, and later review, their own retreat.
  if (r.host.user_id === v.id) redirect(`${back}&error=own`);
  const db = admin();
  // Anyone can sign in as an example host and read a guest's details, so real people can't book one (or the other way round).
  const { data: owner } = r.host.user_id ? await db.from("profiles").select("email").eq("id", r.host.user_id).maybeSingle<{ email: string }>() : { data: null };
  if (mixesExample(v.email, owner?.email ?? "")) redirect(`${back}&error=example`);
  // Places are kept for a while before they're paid for. Three at once is plenty, and stops one person blocking a whole retreat.
  const { count: unpaid } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("guest_id", v.id).eq("status", "pending_payment").neq("retreat_date_id", date.id);
  if ((unpaid ?? 0) >= 3) redirect(`${back}&error=holds`);
  const opt = r.room_options.find((o) => o.id === d.room) ?? r.room_options[0];
  const extras = chosenExtras(d.extras, r.booking_options, d.guests), nights = chosenNights(d.nights, r.booking_options);
  const q = quote({ pricePp: date.price_pp_pence, depositPp: date.deposit_pp_pence, supplementPp: opt?.supplement_pence ?? 0, guests: d.guests, startDate: date.start_date, balanceRule: r.balance_rule,
    extras, nights, nightPp: r.booking_options?.night?.price_pence });
  // An early bird price can end, or a host can change a price, while this page is open. Never charge a total the guest hasn't seen.
  if (q.total !== d.expect) redirect(`${back}&error=price`);

  // Host referral link (/r/<host>) gives the host a lower commission on guests they bring.
  const referral = (await cookies()).get("fyr_ref")?.value === r.host_id;
  const rate = referral ? Math.min(r.host.referral_commission_rate ?? env.referralCommissionRate, r.host.commission_rate ?? env.rates.commission) : (r.host.commission_rate ?? env.rates.commission);

  await db.from("profiles").update({ first_name: d.first_name, last_name: d.last_name, country_of_residence: d.country.toUpperCase() }).eq("id", v.id);
  await db.from("guest_private_details").upsert({ user_id: v.id, phone: d.phone, date_of_birth: d.date_of_birth, updated_at: new Date().toISOString() });

  await releaseOwnHold(v.id, date.id);
  // Never charge a card more than the page said it would.
  const gift = await chosenVoucher(v.id), split = splitWithVoucher(gift?.balance ?? 0, q.payNow);
  if (split.card !== (d.expect_card ?? q.payNow)) redirect(`${back}&error=voucher`);
  const { data: id, error } = await db.rpc("create_booking", { p: {
    ref: newRef(), guest_id: v.id, host_id: r.host_id, retreat_id: r.id, retreat_date_id: date.id,
    room_option_id: opt?.id ?? "", room_choice: opt?.name ?? null, guests_count: d.guests,
    total_pence: q.total, deposit_pence: q.payNow, balance_pence: q.total - q.payNow, balance_due_date: q.balanceDueDate ?? "",
    balance_rule: r.balance_rule, commission_rate: rate, referral, cancellation_policy: r.cancellation_policy,
    extras, extras_pence: q.extras + q.nights, extra_nights: nights,
  } });
  if (error) redirect(`${back}&error=${/not_enough_places/.test(error.message) ? "full" : /not_enough_rooms|room_unavailable/.test(error.message) ? "room" : /date_unavailable/.test(error.message) ? "unavailable" : "server"}`);

  const b = (await loadBooking({ id: id as string }))!;
  redirect(await pay(b, q.payInFull ? "full" : "deposit", gift && { id: gift.id, pence: split.voucher }, `${back}&error=voucher`));
}

/** Opens the payment page. If the voucher was spent somewhere else a moment ago, nothing is charged. */
async function pay(b: FullBooking, kind: "deposit" | "full" | "balance", voucher: { id: string; pence: number } | null, sorry: string): Promise<string> {
  try { return await startCheckout(b, kind, voucher ?? undefined); }
  catch (e) { if ((e as Error).message === VOUCHER_CHANGED) return sorry; throw e; }
}

async function bookingFor(ref: string, who: "guest" | "host") {
  const v = await getViewer();
  if (!v) redirect(`/signin?next=/booking/${ref}`);
  const b = await loadBooking({ ref });
  if (!b) redirect("/account");
  const ok = (who === "guest" ? b.guest_id === v.id : b.host.user_id === v.id) || isAdmin(v); // refunds move money: admins only
  if (!ok) redirect("/account");
  return { v, b };
}

export async function payBalance(formData: FormData) {
  const { b } = await bookingFor(String(formData.get("ref")), "guest");
  if (b.status !== "confirmed" || b.amount_paid_pence >= b.total_pence || b.balance_rule === "on_arrival") redirect(`/booking/${b.ref}`);
  const due = b.total_pence - b.amount_paid_pence, gift = await chosenVoucher(b.guest_id ?? ""), split = splitWithVoucher(gift?.balance ?? 0, due), sorry = `/booking/${b.ref}?error=${say(VOUCHER_CHANGED)}`;
  if (split.card !== Number(formData.get("expect_card") ?? due)) redirect(sorry);
  redirect(await pay(b, "balance", gift && { id: gift.id, pence: split.voucher }, sorry));
}

export async function guestCancel(formData: FormData) {
  const { v, b } = await bookingFor(String(formData.get("ref")), "guest");
  if (formData.get("confirm") !== "yes") redirect(`/booking/${b.ref}?error=confirm`);
  try { await cancelBooking(b, "guest"); } catch (e) { redirect(`/booking/${b.ref}?error=${say((e as Error).message)}`); }
  // An admin can do this for a guest. What guests do themselves isn't part of the activity log.
  if (b.guest_id !== v.id) await staffDid(v, { entity: "booking", id: b.id, action: "guest_cancel", label: b.ref, hostId: b.host_id });
  redirect(`/booking/${b.ref}?cancelled=1`);
}

/** Moves a booking to another date of the same retreat, once, at the same price. */
export async function guestMove(formData: FormData) {
  const { v, b } = await bookingFor(String(formData.get("ref")), "guest");
  const bad = (msg: string): never => redirect(`/booking/${b.ref}?error=${say(msg)}#move`);
  const r = await getRetreatById(b.retreat_id);
  const stop = moveBlock(b, b.date.start_date, r?.booking_options, today());
  if (!r || stop) bad(stop ?? "This booking can’t be moved.");
  const to = (await moveOptions(b, r!)).find((d) => d.id === formData.get("date"));
  if (!to) bad("Choose one of the dates in the list.");
  if (formData.get("confirm") !== "yes") bad("Please tick the box to confirm the new date.");
  const due = b.balance_due_date && b.amount_paid_pence < b.total_pence ? addDays(to!.start_date, -BALANCE_DAYS) : null;
  const { error } = await admin().rpc("move_booking", { p_booking: b.id, p_date: to!.id, p_balance_due: due });
  if (error) bad(/not_enough/.test(error.message) ? "Those places were just taken. Please choose another date." : "We couldn’t move your booking. Please try again, or message your host.");
  await afterMove(b.id);
  if (b.guest_id !== v.id) await staffDid(v, { entity: "booking", id: b.id, action: "guest_move", label: b.ref, hostId: b.host_id, changes: change("Dates", dateRange(b.date.start_date, b.date.end_date), dateRange(to!.start_date, to!.end_date)) });
  redirect(`/booking/${b.ref}?moved=1`);
}

export async function hostCancel(formData: FormData) {
  const { v, b } = await bookingFor(String(formData.get("ref")), "host");
  const reason = String(formData.get("reason") || "").trim();
  if (!reason) redirect(`/host/bookings?error=${say("Please give the guest a reason.")}`);
  if (String(formData.get("confirm_word") ?? "").trim().toUpperCase() !== "CANCEL") redirect(`/host/bookings?error=${say("Nothing was cancelled. Type CANCEL in the box to confirm.")}`);
  try { await cancelBooking(b, "host", reason); } catch (e) { redirect(`/host/bookings?error=${say((e as Error).message)}`); }
  const did = { entity: "booking", id: b.id, action: "host_cancel", label: b.ref, note: reason };
  if (b.host.user_id === v.id) await hostDid({ ...v, host: b.host }, did); else await staffDid(v, { ...did, hostId: b.host_id });
  redirect("/host/bookings?done=cancel");
}

const choice = <T extends [string, ...string[]]>(xs: T) => z.preprocess((x) => x || undefined, z.enum(xs).optional()); // "Not sure yet" arrives empty
const PreArrival = z.object({
  ref: z.string(),
  emergency_contact_name: z.string().trim().min(1).max(120), emergency_contact_relationship: z.string().trim().max(60).optional(),
  emergency_contact_phone: z.string().trim().min(6).max(40), yoga_level: z.string().max(40).optional(),
  dietary_needs: z.string().max(500).optional(), allergies: z.string().max(500).optional(), health_notes: z.string().max(2000).optional(),
  health_consent: z.literal("on").optional(),
  arrival_local: z.string().max(20).optional(), departure_local: z.string().max(20).optional(), flight_number: z.string().max(20).optional(),
  pickup_needed: choice(["yes", "no"]), travel_plan: choice(["retreat_only", "part_of_longer_trip", "continuous_travel"]),
});

/** Pre-arrival form: saves to the guest's profile (for next time) and to this booking. */
export async function savePreArrival(formData: FormData) {
  const raw = Object.fromEntries(formData) as Record<string, string>;
  const { v, b } = await bookingFor(raw.ref, "guest");
  const parsed = PreArrival.safeParse(raw);
  if (!parsed.success) redirect(`/booking/${b.ref}/pre-arrival?error=${say(parsed.error.issues[0].path.join(".") + ": " + parsed.error.issues[0].message)}`);
  const d = parsed.data;
  const health = d.health_notes?.trim();
  if (health && !d.health_consent) redirect(`/booking/${b.ref}/pre-arrival?error=${say("Please tick the consent box to share health information, or leave it empty.")}`);
  const db = admin();
  await db.from("guest_private_details").upsert({
    user_id: v.id, emergency_contact_name: d.emergency_contact_name, emergency_contact_relationship: d.emergency_contact_relationship || null,
    emergency_contact_phone: d.emergency_contact_phone, dietary_needs: d.dietary_needs || null, allergies: d.allergies || null,
    health_notes: health || null, health_consent: !!health, health_consent_at: health ? new Date().toISOString() : null, updated_at: new Date().toISOString(),
  });
  if (d.yoga_level) await db.from("profiles").update({ yoga_level: d.yoga_level }).eq("id", v.id);
  await db.from("booking_guest_info").upsert({
    booking_id: b.id, arrival_local: d.arrival_local || null, departure_local: d.departure_local || null, flight_number: d.flight_number || null,
    pickup_needed: d.pickup_needed ? d.pickup_needed === "yes" : null, travel_plan: d.travel_plan ?? null, yoga_level: d.yoga_level || null,
    pre_arrival_form_status: "completed", updated_at: new Date().toISOString(),
  });
  redirect(`/booking/${b.ref}?saved=pre-arrival`);
}
