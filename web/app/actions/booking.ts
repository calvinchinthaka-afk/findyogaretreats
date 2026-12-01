"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { admin } from "@/lib/supabase/server";
import { getViewer, isModerator } from "@/lib/auth";
import { env } from "@/lib/env";
import { getRetreatBySlug, spacesLeft } from "@/lib/retreats";
import { createCheckout, loadBooking, newRef, priceFor, cancelBooking, acceptRequest, declineRequest } from "@/lib/bookings";

const Details = z.object({
  slug: z.string(), date: z.string().uuid(), room: z.string().uuid(), guests: z.coerce.number().int().min(1).max(12),
  first_name: z.string().trim().min(1).max(80), last_name: z.string().trim().min(1).max(80),
  email: z.string().trim().email(), phone: z.string().trim().max(40).optional(),
  experience: z.string().max(80).optional(), diet: z.string().max(300).optional(), note: z.string().max(2000).optional(),
  agree: z.literal("on"),
});

/** Checkout step 1 → creates the booking and sends the guest to Stripe. */
export async function startBooking(formData: FormData) {
  const raw = Object.fromEntries(formData) as Record<string, string>;
  const back = `/book/${raw.slug}?date=${raw.date}&room=${raw.room}&guests=${raw.guests}`;
  const v = await getViewer();
  if (!v) redirect(`/signin?next=${encodeURIComponent(back)}`);
  const parsed = Details.safeParse(raw);
  if (!parsed.success) redirect(`${back}&error=${parsed.error.issues[0].path[0] === "agree" ? "agree" : "details"}`);
  const d = parsed.data;

  const r = await getRetreatBySlug(d.slug);
  const date = r?.dates.find((x) => x.id === d.date);
  const room = r?.rooms.find((x) => x.id === d.room);
  if (!r || !date || !room || r.status !== "approved" || r.host.status !== "approved" || !r.host.payouts_enabled) redirect(`${back}&error=unavailable`);
  const left = (await spacesLeft([date.id]))[date.id] ?? 0;
  if (left < d.guests) redirect(`${back}&error=full`);

  const price = priceFor(r, room.price, date.start_date, d.guests);
  const db = admin();
  const { data: booking, error } = await db.from("bookings").insert({
    ref: newRef(), retreat_id: r.id, date_id: date.id, room_id: room.id, host_id: r.host_id, guest_id: v.id,
    guests: d.guests, first_name: d.first_name, last_name: d.last_name, email: d.email, phone: d.phone || null,
    experience: d.experience || null, diet: d.diet || null, note: d.note || null,
    currency: r.currency, unit_price: room.price, total: price.total, deposit: price.deposit, balance: price.balance,
    balance_due_date: price.balanceDueDate, commission_rate: r.host.commission_rate ?? env.commissionRate,
    cancellation_policy: r.cancellation_policy, free_cancel_days: r.free_cancel_days, status: "pending_payment",
  }).select("id").single();
  if (error) { console.error(error); redirect(`${back}&error=server`); }
  if (!v.profile.phone && d.phone) await db.from("profiles").update({ phone: d.phone, full_name: v.profile.full_name ?? `${d.first_name} ${d.last_name}` }).eq("id", v.id);

  const full = (await loadBooking({ id: booking.id }))!;
  const url = await createCheckout(full, price.balance ? "deposit" : "full");
  redirect(url);
}

async function bookingFor(ref: string, who: "guest" | "host" | "any") {
  const v = await getViewer();
  if (!v) redirect(`/signin?next=/booking/${ref}`);
  const b = await loadBooking({ ref });
  if (!b) redirect("/account");
  const ok = (who !== "host" && b.guest_id === v.id) || (who !== "guest" && b.host.user_id === v.id) || isModerator(v);
  if (!ok) redirect("/account");
  return { v, b };
}

export async function payBalance(formData: FormData) {
  const { b } = await bookingFor(String(formData.get("ref")), "guest");
  if (b.status !== "confirmed" || b.amount_paid >= b.total) redirect(`/booking/${b.ref}`);
  redirect(await createCheckout(b, "balance"));
}

export async function guestCancel(formData: FormData) {
  const { b } = await bookingFor(String(formData.get("ref")), "guest");
  if (formData.get("confirm") !== "yes") redirect(`/booking/${b.ref}?error=confirm`);
  await cancelBooking(b, "guest");
  redirect(`/booking/${b.ref}?cancelled=1`);
}

export async function hostRespond(formData: FormData) {
  const { b } = await bookingFor(String(formData.get("ref")), "host");
  const answer = formData.get("answer");
  try {
    if (answer === "accept") await acceptRequest(b);
    else if (answer === "decline") await declineRequest(b, "declined");
    else if (answer === "cancel") await cancelBooking(b, "host", String(formData.get("reason") || "") || undefined);
  } catch (e) {
    redirect(`/host/bookings?error=${encodeURIComponent((e as Error).message)}`);
  }
  redirect(`/host/bookings?done=${answer}`);
}
