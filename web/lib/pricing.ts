// What a guest pays and when. Pure functions shared by the booking box and checkout.
import { addDays, today } from "./format.ts";
import type { BookedExtra } from "./booking-options.ts";

export const BALANCE_DAYS = 30;   // balance due 30 days before; bookings inside 30 days pay in full

export function quote(o: {
  pricePp: number; depositPp: number; supplementPp?: number; guests: number; startDate: string;
  balanceRule: "30_days_before" | "on_arrival"; bookedOn?: string; extras?: Pick<BookedExtra, "qty" | "unit_pence">[]; nights?: number; nightPp?: number;
}) {
  const on = o.bookedOn ?? today();
  const extras = (o.extras ?? []).reduce((s, x) => s + x.qty * x.unit_pence, 0);
  const nights = (o.nights ?? 0) * (o.nightPp ?? 0) * o.guests;
  const stay = (o.pricePp + (o.supplementPp ?? 0)) * o.guests;
  const total = stay + nights + extras;
  const base = { stay, nights, extras, total };
  if (o.balanceRule === "on_arrival") {
    // The rest goes straight to the host, so extras and extra nights are paid here, now, with the deposit.
    const deposit = Math.min(total, Math.min(stay, o.depositPp * o.guests) + nights + extras);
    return { ...base, payNow: deposit, balance: total - deposit, balanceDueDate: null as string | null, balanceOnArrival: total - deposit > 0, payInFull: deposit >= total };
  }
  const deposit = Math.min(total, o.depositPp * o.guests);
  const due = addDays(o.startDate, -BALANCE_DAYS);
  const payInFull = due <= on || deposit >= total;
  return { ...base, payNow: payInFull ? total : deposit, balance: payInFull ? 0 : total - deposit, balanceDueDate: payInFull ? null : due, balanceOnArrival: false, payInFull };
}
