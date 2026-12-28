import "server-only";
import { roomsLeft, type RetreatWithParts } from "./retreats";
import { canStillBook, unitsNeeded } from "./booking-options.ts";
import { BALANCE_DAYS } from "./pricing.ts";
import { addDays, today } from "./format";
import type { FullBooking } from "./bookings";
import type { RetreatDate } from "./types";

/** Dates this booking can move to: enough places, the same room, the same total, and enough time to pay any balance. */
export async function moveOptions(b: FullBooking, r: RetreatWithParts): Promise<RetreatDate[]> {
  const on = today();
  const opt = r.room_options.find((o) => o.id === b.room_option_id);
  const left = await roomsLeft(r.id);
  const owes = b.balance_rule === "30_days_before" && b.total_pence > b.amount_paid_pence;
  return r.dates.filter((d) => {
    if (d.id === b.retreat_date_id || !canStillBook(d, r.booking_options, on) || d.spots_left < b.guests_count) return false;
    if (owes && addDays(d.start_date, -BALANCE_DAYS) <= on) return false;
    const rooms = opt && left[d.id]?.[opt.id];
    if (opt && rooms !== undefined && rooms < unitsNeeded(opt, b.guests_count)) return false;
    // Compared at full price, so an early bird saving on either date never blocks a move.
    return d.price_pp_pence === b.date.price_pp_pence;
  });
}
