// What a guest pays and when. Pure function shared by the booking box and checkout.
import { addDays, today } from "./format.ts";

export const BALANCE_DAYS = 30;   // balance due 30 days before; bookings inside 30 days pay in full

export function quote(o: {
  pricePp: number; depositPp: number; supplementPp?: number; guests: number; startDate: string;
  balanceRule: "30_days_before" | "on_arrival"; bookedOn?: string;
}) {
  const on = o.bookedOn ?? today();
  const total = (o.pricePp + (o.supplementPp ?? 0)) * o.guests;
  const deposit = Math.min(total, o.depositPp * o.guests);
  if (o.balanceRule === "on_arrival") {
    return { total, payNow: deposit, balance: total - deposit, balanceDueDate: null as string | null, balanceOnArrival: total - deposit > 0, payInFull: deposit >= total };
  }
  const due = addDays(o.startDate, -BALANCE_DAYS);
  const payInFull = due <= on || deposit >= total;
  return { total, payNow: payInFull ? total : deposit, balance: payInFull ? 0 : total - deposit, balanceDueDate: payInFull ? null : due, balanceOnArrival: false, payInFull };
}
