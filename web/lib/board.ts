import "server-only";
import { admin } from "./supabase/server";
import { addDays, today } from "./format";
import { bookedLines } from "./booking-options.ts";
import type { Room } from "./types";

export interface BoardGuest {
  bookingId: string; ref: string; name: string; country: string | null; guests: number; roomChoice: string | null; extras: string[];
  payment: "deposit paid" | "balance due" | "paid in full" | "rest on arrival" | "balance overdue";
  total: number; paid: number; roomId: string | null; dietary: string | null; allergies: string | null; health: string | null;
  emergency: string | null; phone: string | null; age: number | null; yogaLevel: string | null; arrival: string | null; departure: string | null;
  flight: string | null; pickup: boolean | null; travelPlan: string | null; notes: string | null; form: string;
}
export interface Board {
  dateId: string; retreatTitle: string; retreatId: string; start: string; end: string; capacity: number; timezone: string;
  rooms: Room[]; guests: BoardGuest[]; open: boolean;
  finance: { total: number; deposits: number; balancesDue: number; onArrival: number; commission: number; cardFees: number; payouts: number; released: number };
}

/** Everything a host needs for one retreat date. Guest details only while access lasts (30 days after the end). */
export async function loadBoard(hostId: string, dateId: string): Promise<Board | null> {
  const db = admin();
  const { data: d } = await db.from("retreat_dates").select("*, retreat:retreats!inner(id, title, host_id, venue_id)").eq("id", dateId).maybeSingle();
  const retreat = d?.retreat as { id: string; title: string; host_id: string; venue_id: string | null } | undefined;
  if (!d || retreat!.host_id !== hostId) return null;
  const open = addDays(d.end_date, 30) >= today();
  const [{ data: venue }, { data: bookings }] = await Promise.all([
    retreat!.venue_id ? db.from("venues").select("timezone, rooms(*)").eq("id", retreat!.venue_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from("bookings").select("*, guest:profiles(first_name, last_name, country_of_residence, yoga_level), info:booking_guest_info(*), payouts(amount_pence, commission_pence, card_fee_pence, reversed_pence, status)")
      .eq("retreat_date_id", dateId).in("status", ["confirmed", "completed"]).order("created_at"),
  ]);
  const ids = (bookings ?? []).map((b) => b.guest_id as string);
  const { data: privs } = open && ids.length ? await db.from("guest_private_details").select("*").in("user_id", ids) : { data: [] };
  const priv = new Map((privs ?? []).map((p) => [p.user_id as string, p]));
  const age = (dob: string | null) => (dob ? Math.floor((Date.parse(d.start_date) - Date.parse(dob)) / (365.25 * 86400000)) : null);
  const finance = { total: 0, deposits: 0, balancesDue: 0, onArrival: 0, commission: 0, cardFees: 0, payouts: 0, released: 0 };
  const guests: BoardGuest[] = (bookings ?? []).map((b) => {
    const g = b.guest as { first_name: string | null; last_name: string | null; country_of_residence: string | null; yoga_level: string | null };
    const info = (Array.isArray(b.info) ? b.info[0] : b.info) ?? {};
    const p = priv.get(b.guest_id) ?? {};
    const owed = b.total_pence - b.amount_paid_pence;
    finance.total += b.total_pence; finance.deposits += Math.min(b.amount_paid_pence, b.deposit_pence);
    if (b.balance_rule === "on_arrival") finance.onArrival += owed; else finance.balancesDue += owed;
    for (const x of b.payouts as { amount_pence: number; commission_pence: number; card_fee_pence: number; reversed_pence: number; status: string }[]) {
      if (x.status === "cancelled") continue;
      finance.commission += x.commission_pence; finance.cardFees += x.card_fee_pence; finance.payouts += x.amount_pence - x.reversed_pence;
      if (x.status === "released") finance.released += x.amount_pence - x.reversed_pence;
    }
    const payment: BoardGuest["payment"] = owed <= 0 ? "paid in full" : b.balance_rule === "on_arrival" ? "rest on arrival"
      : b.balance_due_date && b.balance_due_date < today() ? "balance overdue" : b.balance_due_date && addDays(b.balance_due_date, -14) <= today() ? "balance due" : "deposit paid";
    return {
      bookingId: b.id, ref: b.ref, name: open ? [g.first_name, g.last_name].filter(Boolean).join(" ") : `${g.first_name ?? "Guest"}`,
      country: g.country_of_residence, guests: b.guests_count, roomChoice: b.room_choice, extras: bookedLines(b), payment, total: b.total_pence, paid: b.amount_paid_pence,
      roomId: info.room_id ?? null, dietary: open ? p.dietary_needs ?? null : null, allergies: open ? p.allergies ?? null : null,
      health: open && p.health_consent ? p.health_notes ?? null : null,
      emergency: open && p.emergency_contact_name ? `${p.emergency_contact_name}${p.emergency_contact_relationship ? ` (${p.emergency_contact_relationship})` : ""} ${p.emergency_contact_phone ?? ""}` : null,
      phone: open ? p.phone ?? null : null, age: open ? age(p.date_of_birth ?? null) : null, yogaLevel: info.yoga_level ?? g.yoga_level,
      arrival: open ? info.arrival_local ?? null : null, departure: open ? info.departure_local ?? null : null, flight: open ? info.flight_number ?? null : null,
      pickup: info.pickup_needed ?? null, travelPlan: info.travel_plan ?? null, notes: info.host_notes ?? null, form: info.pre_arrival_form_status ?? "not_sent",
    };
  });
  const v = venue as { timezone: string; rooms: Room[] } | null;
  return {
    dateId, retreatId: retreat!.id, retreatTitle: retreat!.title, start: d.start_date, end: d.end_date, capacity: d.capacity, open,
    timezone: v?.timezone ?? "UTC", rooms: (v?.rooms ?? []).sort((a, b) => a.sort - b.sort), guests, finance,
  };
}
