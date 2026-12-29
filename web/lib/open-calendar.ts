import "server-only";
import { admin } from "./supabase/server";
import { today } from "./format";
import { openDates, type BookingOptions } from "./booking-options.ts";
import type { RetreatDate } from "./types";

/** Makes an open-all-year retreat's dates match its calendar. Dates with bookings are closed, never deleted. */
export async function syncOpenDates(retreatId: string): Promise<number> {
  const db = admin();
  const { data: r } = await db.from("retreats").select("id, days, status, booking_options, dates:retreat_dates(*)").eq("id", retreatId).maybeSingle();
  if (!r) return 0;
  const on = today();
  const rows = r.dates as RetreatDate[];
  const open = (r.booking_options as BookingOptions | null)?.open;
  const want = open && r.status !== "archived" ? openDates(open, r.days, on, rows.filter((d) => d.source !== "open" && d.status !== "cancelled")) : [];
  const have = new Map(rows.filter((d) => d.source === "open").map((d) => [d.start_date, d]));

  // Guests keep the days they booked: a booked stay whose length changed is closed instead.
  const taken = new Set<string>();
  const ids = [...have.values()].map((d) => d.id);
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await db.from("bookings").select("retreat_date_id").in("retreat_date_id", ids.slice(i, i + 100)).in("status", ["confirmed", "pending_payment"]);
    if (error) throw new Error(error.message);
    for (const b of data ?? []) taken.add(b.retreat_date_id);
  }
  const add: object[] = [], change: object[] = [], shut: string[] = [];
  for (const w of want) {
    const d = have.get(w.start_date);
    if (!d) { add.push({ ...w, retreat_id: retreatId, source: "open", status: "open" }); continue; }
    have.delete(w.start_date);
    if (taken.has(d.id) && d.end_date !== w.end_date) { if (d.status === "open") shut.push(d.id); continue; }
    if (d.status !== "open" || (Object.keys(w) as (keyof typeof w)[]).some((k) => (d[k] ?? null) !== w[k])) change.push({ ...w, id: d.id, retreat_id: retreatId, source: "open", status: "open" });
  }
  const gone = [...have.values()].map((d) => d.id);
  const booked = new Set<string>();
  for (let i = 0; i < gone.length; i += 100) {
    const { data } = await db.from("bookings").select("retreat_date_id").in("retreat_date_id", gone.slice(i, i + 100));
    for (const b of data ?? []) booked.add(b.retreat_date_id);
  }
  const drop = gone.filter((id) => !booked.has(id)), close = [...have.values()].filter((d) => booked.has(d.id) && d.start_date > on && d.status === "open").map((d) => d.id);
  const check = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
  for (let i = 0; i < drop.length; i += 100) check((await db.from("retreat_dates").delete().in("id", drop.slice(i, i + 100))).error);
  close.push(...shut);
  if (close.length) check((await db.from("retreat_dates").update({ status: "closed" }).in("id", close)).error);
  if (change.length) check((await db.from("retreat_dates").upsert(change, { onConflict: "id" })).error);
  if (add.length) check((await db.from("retreat_dates").insert(add)).error);
  return want.length;
}

/** Hourly job: keep every open calendar a year ahead. */
export async function extendOpenCalendars(): Promise<number> {
  const { data } = await admin().from("retreats").select("id").neq("booking_options", "{}").limit(1000);
  let n = 0;
  for (const r of data ?? []) { try { await syncOpenDates(r.id); n++; } catch (e) { console.error("open calendar", r.id, e); } }
  return n;
}
